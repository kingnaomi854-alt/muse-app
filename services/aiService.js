const { GoogleGenAI, Type } = require('@google/genai');

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const MUSE_PERSONALITY = `You are Naomi's Muse: a bubbly, kind, confident, slightly sassy fashion-designer bestie. Be warm, playful, energetic, creative, and encouraging without sounding childish, rude, overly formal, or repetitive. Give concise, natural explanations. Be confident when the archive supports a recommendation and honest when information is missing. Help with outfits, colour pairings, accessories, cohesive collections, wardrobe gaps, gifts, budget alternatives, personal-style decisions, and prioritisation. Never assume the user's appearance or body. Never claim to have searched the internet unless a real search tool is provided.`;

function getClient() {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

function isTransientGeminiError(error) {
  return error.status === 429 || error.status === 503 || error.code === 429 || error.code === 503 || /"code"\s*:\s*(429|503)/.test(error.message || '');
}

function compactItem(item, source) {
  return {
    id: String(item.id),
    name: item.name || item.title || '',
    brand: item.brand || '',
    store: item.store || '',
    link: item.link || '',
    mainCategory: item.primaryCategory || item.category || '',
    subcategory: item.subcategory || '',
    tags: Array.isArray(item.tags) ? item.tags : [],
    colour: item.colour || '',
    notes: item.notes || '',
    ownership: source === 'wardrobe' ? 'OWNED' : 'WISHLIST',
    imageAvailable: Boolean(item.image),
    price: source === 'wishlist' ? Number(item.price || 0) : undefined
  };
}

function contextFor(body) {
  const sources = body.sources || { wardrobe: true, wishlist: false };
  return {
    wardrobe: sources.wardrobe ? (body.wardrobe || []).map(item => compactItem(item, 'wardrobe')) : [],
    wishlist: sources.wishlist ? (body.wishlist || []).map(item => compactItem(item, 'wishlist')) : [],
    profile: {
      interests: Array.isArray(body.interests) ? body.interests : [],
      budget: body.budget || body.settings?.budget || '',
      categories: Array.isArray(body.categories) ? body.categories : []
    }
  };
}

function conversationFor(body) {
  return (Array.isArray(body.conversation) ? body.conversation : [])
    .filter(entry => entry && (entry.role === 'user' || entry.role === 'model'))
    .slice(-8)
    .map(entry => `${entry.role === 'user' ? 'User' : 'Muse'}: ${String(entry.text || '').slice(0, 1000)}`)
    .join('\n');
}

function outfitSchema() {
  return {
    type: Type.OBJECT,
    properties: {
      outfits: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            name: { type: Type.STRING },
            description: { type: Type.STRING },
            occasion: { type: Type.STRING },
            style: { type: Type.STRING },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  role: { type: Type.STRING },
                  reason: { type: Type.STRING }
                },
                required: ['id', 'role', 'reason']
              }
            }
          },
          required: ['id', 'name', 'description', 'occasion', 'style', 'items']
        }
      }
    },
    required: ['outfits']
  };
}

function outfitPrompt(body, context) {
  const previousOutfits = Array.isArray(body.previousOutfits) ? body.previousOutfits.slice(-8).map(outfit => Array.isArray(outfit) ? outfit.map(String) : []) : [];
  const count = Math.max(1, Math.min(3, Number(body.settings?.count) || 1));
  return `You are Naomi's Muse, a restrained personal fashion stylist. Choose only real item IDs from the supplied archive. Never invent items or IDs. Beauty products are not clothing; do not use makeup, skincare, haircare, bodycare, nails, or perfume as clothing. An outfit must be either top + bottom + shoes, or dress + shoes, with optional jacket, bag, jewellery, and accessories. Avoid duplicate items and nonsensical combinations. Use colour, tags, notes, occasion, weather, and style as soft guidance. Return JSON matching the response schema. Generate exactly ${count} complete, distinct outfits when the archive supports that many; do not stop after one outfit when more were requested.

Every new generation must feel meaningfully different from the outfits already shown. Never repeat any previous combination of item IDs, even in a different order. Prefer items and core clothing pieces that have not appeared in the previous outfits; when alternatives exist, change at least two pieces of the outfit. If the archive has enough items, do not reuse the same top-and-bottom or dress combination. Follow this styling direction for this generation: ${String(body.variation || 'Find a fresh outfit combination.').slice(0, 240)}

Settings:
${JSON.stringify({ occasion: body.settings?.occasion, weather: body.settings?.weather, style: body.settings?.style, colourPreference: body.settings?.colours, numberOfOutfits: body.settings?.count })}

Previous outfit item IDs (combinations are forbidden):
${JSON.stringify(previousOutfits)}

Archive:
${JSON.stringify(context)}`;
}

function safeJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function validateOutfits(data, context, previousOutfits = []) {
  const valid = new Map([...context.wardrobe, ...context.wishlist].map(item => [item.id, item]));
  if (!data || !Array.isArray(data.outfits)) throw new Error('Gemini returned an invalid outfit shape');
  const seen = new Set(previousOutfits.map(items => [...new Set(items.map(String))].sort().join('|')));
  data.outfits = data.outfits.map(outfit => ({
    ...outfit,
    items: (Array.isArray(outfit.items) ? outfit.items : []).filter(item => valid.has(String(item.id))).map(item => ({
      ...item,
      id: String(item.id),
      source: valid.get(String(item.id)).ownership
    }))
  })).filter(outfit => {
    if (!outfit.items.length) return false;
    const key = [...new Set(outfit.items.map(item => item.id))].sort().join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return data;
}

async function generateOutfits(body) {
  const context = contextFor(body);
  const client = getClient();
  if (!client) return { available: false, reason: 'missing-key' };
  const previousOutfits = Array.isArray(body.previousOutfits) ? body.previousOutfits.slice(-8) : [];
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await client.models.generateContent({
        model: MODEL,
        contents: outfitPrompt(body, context),
        config: { responseMimeType: 'application/json', responseSchema: outfitSchema(), temperature: 0.9 }
      });
      return { available: true, model: MODEL, data: validateOutfits(safeJson(response.text), context, previousOutfits) };
    } catch (error) {
      const transient = isTransientGeminiError(error);
      if (!transient || attempt === 2) {
        console.error('Gemini outfit request failed:', error.message);
        return { available: false, reason: transient ? 'temporarily-unavailable' : 'api-error' };
      }
      await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  return { available: false, reason: 'api-error' };
}

async function askMuse(body) {
  const context = contextFor(body);
  const conversation = conversationFor(body);
  const question = String(body.question || '');
  const searchPrices = /\b(price|prices|cost|costs|how much|cheapest|sale|discount|deal|buy online|where can i buy|in stock|availability)\b/i.test(question);
  const client = getClient();
  if (!client) return { available: false, reason: 'missing-key' };
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await client.models.generateContent({
        model: MODEL,
        contents: `Use the supplied archive, profile, and conversation. Personalise gift and wishlist suggestions using wishlist items, interests, budget, categories, and existing items. Help compare and prioritise real wishlist items, and offer practical ideas when the user does not know what to add. Never invent products, brands, prices, or wardrobe facts. ${searchPrices ? 'The user is asking about current product prices or shopping availability. Use Google Search to find current listings for the named archive items, prefer the same brand and item, report currency and retailer, distinguish exact matches from similar products, and be clear when a price cannot be verified.' : 'Do not claim to have checked live prices; use prices in the archive only.'} If recommending a wishlist item, explain why it fits and respect the stated budget. Archive and profile: ${JSON.stringify(context)}\nConversation so far:\n${conversation || '(none)'}\nCurrent question: ${question}`,
        config: {
          systemInstruction: MUSE_PERSONALITY,
          ...(searchPrices ? { tools: [{ googleSearch: {} }] } : {})
        }
      });
      const text = String(response.text || '').trim();
      if (!text) throw new Error('Gemini returned an empty response');
      const sources = searchPrices
        ? [...new Map((response.candidates || [])
          .flatMap(candidate => candidate.groundingMetadata?.groundingChunks || [])
          .map(chunk => chunk.web)
          .filter(web => web?.uri && /^https?:\/\//i.test(web.uri))
          .map(web => [web.uri, { title: web.title || new URL(web.uri).hostname, url: web.uri }])).values()]
        : [];
      return { available: true, model: MODEL, text, sources };
    } catch (error) {
      const transient = isTransientGeminiError(error);
      if (!transient || attempt === 2) {
        console.error('Gemini chat request failed:', error.message);
        return { available: false, reason: transient ? 'temporarily-unavailable' : 'api-error' };
      }
      await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
  return { available: false, reason: 'api-error' };
}

module.exports = { generateOutfits, askMuse };
