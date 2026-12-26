let v3Image='';
function resizeDataUrl(dataUrl,maxWidth=1200){
  return new Promise((resolve,reject)=>{
    const img=new Image();

    img.onload=()=>{
      const ratio=Math.min(1,maxWidth / Math.max(img.width,img.height));
      const width=Math.max(1,Math.round(img.width * ratio));
      const height=Math.max(1,Math.round(img.height * ratio));

      const canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=height;

      const ctx=canvas.getContext('2d');

      // Keep transparency
      ctx.clearRect(0,0,width,height);
      ctx.drawImage(img,0,0,width,height);

      // PNG preserves transparent backgrounds
      resolve(canvas.toDataURL('image/png'));
    };

    img.onerror=()=>reject(new Error('Image load failed'));
    img.src=dataUrl;
  });
}

function stripWhiteBackground(dataUrl, threshold=245){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>{
      const canvas=document.createElement('canvas');
      canvas.width=img.width;
      canvas.height=img.height;
      const ctx=canvas.getContext('2d');
      ctx.drawImage(img,0,0);
      const imageData=ctx.getImageData(0,0,canvas.width,canvas.height);
      const pixels=imageData.data;
      const edgeBuffer=Math.max(8,Math.min(canvas.width,canvas.height)*0.08);

      for(let y=0;y<canvas.height;y++){
        for(let x=0;x<canvas.width;x++){
          const index=(y * canvas.width + x) * 4;
          const r=pixels[index],g=pixels[index+1],b=pixels[index+2];
          const isNearEdge=x<=edgeBuffer||y<=edgeBuffer||x>=canvas.width-edgeBuffer||y>=canvas.height-edgeBuffer;
          const isNearWhite=r>=threshold&&g>=threshold&&b>=threshold;

          if(isNearWhite&&isNearEdge){
            pixels[index+3]=0;
          }
        }
      }

      ctx.putImageData(imageData,0,0);
      const webp=canvas.toDataURL('image/webp',0.82);
      resolve(webp.startsWith('data:image/webp')?webp:canvas.toDataURL('image/png'));
    };
    img.onerror=()=>reject(new Error('Image transparency failed'));
    img.src=dataUrl;
  });
}
function openForm(kind,id){
  const old=id?[...state.wishlist,...state.wardrobe].find(item=>item.id===id)||{}:{};
  v3Image=cleanV3(old.image||'');
  const previewImage=v3Image.startsWith('muse-image:')||v3Image.startsWith('muse-storage:')?'assets/image-removebg-preview(18).png':v3Image;
  const previewKey=v3Image.startsWith('muse-image:')?v3Image.slice('muse-image:'.length):'';
  const previewPath=v3Image.startsWith('muse-storage:')?v3Image.slice('muse-storage:'.length):'';
  let tags=(old.tags||[]).map(tag=>String(tag).replace(/^#/,'').trim()).filter(Boolean);
  const inspiration=kind==='inspiration';
  const options=inspiration?inspCategories:primaryCategories;
  const select=(name,values,current,empty='')=>`<select name="${name}">${empty?`<option value="">${empty}</option>`:''}${values.map(value=>`<option ${value===current?'selected':''}>${esc(value)}</option>`).join('')}</select>`;
  const fields=inspiration?`<div class="field"><label>Title</label><input name="title" required value="${esc(old.title)}"></div><div class="field"><label>Category</label>${select('category',inspCategories,old.category)}</div><div class="field full"><label>Optional link</label><input type="url" name="link" value="${esc(old.link)}"></div>`:`<div class="field"><label>${kind==='wishlist'?'Product':'Item'} name</label><input name="name" required value="${esc(old.name)}"></div><div class="field"><label>Brand</label><input name="brand" value="${esc(old.brand)}"></div><div class="field"><label>Store</label><input name="store" value="${esc(old.store)}"></div>${kind==='wishlist'?`<div class="field"><label>Price</label><input type="number" step=".01" name="price" value="${old.price||''}"></div><div class="field"><label>Product link</label><input type="url" name="link" value="${esc(old.link)}"></div>`:''}<div class="field"><label>Primary category</label>${select('primaryCategory',options,primaryV3(old))}</div><div class="field"><label>Subcategory</label>${select('subcategory',jewellerySubs,old.subcategory,'None')}</div><div class="field"><label>Colour</label><input name="colour" value="${esc(old.colour)}"></div><div class="field"><label>Size</label><input name="size" value="${esc(old.size)}"></div>${kind==='wishlist'?`<div class="field"><label>Priority</label>${select('priority',['must','want','maybe'],old.priority||'want')}</div><div class="field"><label>Status</label>${select('status',['Want','Saving For','Ordered','Arrived','Owned'],old.status||'Want')}</div>`:''}`;
  const renderTags=()=>tags.map(tag=>`<span class="tag-chip">#${esc(tag)} <button type="button" data-remove-tag="${esc(tag)}">×</button></span>`).join('')+'<input id="tag-input" placeholder="Type a tag, press Enter">';
  document.querySelector('#modal-root').innerHTML=`<div class="modal-backdrop"><div class="modal"><div class="modal-head"><div><div class="eyebrow">${id?'edit':'new'} / ${kind}</div><h2>${id?'Edit':'Add'} ${kind}</h2></div><button class="close">×</button></div><form id="item-form"><div class="upload"><img id="preview" src="${esc(previewImage)}" ${previewKey?`data-muse-image="${esc(previewKey)}"`:''} ${previewPath?`data-muse-storage="${esc(previewPath)}"`:''} style="${v3Image?'':'display:none'}"><label>Upload a photo <input id="image" type="file" accept="image/*" hidden></label></div><div class="form-grid">${fields}<div class="field full"><label>Tags</label><div class="tag-editor" id="tag-editor">${renderTags()}</div></div><div class="field full"><label>Notes</label><textarea name="notes">${esc(old.notes)}</textarea></div></div><div class="modal-foot"><button type="button" class="ghost close">Cancel</button><button class="primary">Save item</button></div></form></div></div>`;
  const wireTags=()=>{document.querySelectorAll('[data-remove-tag]').forEach(button=>button.onclick=()=>{tags=tags.filter(tag=>tag!==button.dataset.removeTag);document.querySelector('#tag-editor').innerHTML=renderTags();wireTags()});document.querySelector('#tag-input').onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();const tag=event.target.value.trim().replace(/^#/,'').toLowerCase();if(tag&&!tags.includes(tag))tags.push(tag);event.target.value='';document.querySelector('#tag-editor').innerHTML=renderTags();wireTags()}}};
  document.querySelectorAll('.close').forEach(button=>button.onclick=closeModal);wireTags();
  document.querySelector('#image').onchange=async event=>{const file=event.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=async ()=>{try{const resized=await resizeDataUrl(reader.result,1400,0.72);v3Image=await stripWhiteBackground(resized,245);document.querySelector('#preview').src=v3Image;document.querySelector('#preview').style.display='block';}catch(error){console.error('Image resize failed, falling back to original.', error);v3Image=String(reader.result||'');document.querySelector('#preview').src=v3Image;document.querySelector('#preview').style.display='block';}};reader.readAsDataURL(file)};
  document.querySelector('#item-form').onsubmit=async event=>{event.preventDefault();const form=event.currentTarget,button=form.querySelector('button.primary'),previous=state[kind];button.disabled=true;const data=Object.fromEntries(new FormData(form));data.image=v3Image||'https://images.unsplash.com/photo-1496747611176-843222e1e57c?w=900&q=80';data.link=cleanV3(data.link);data.tags=tags;data.date=old.date||new Date().toISOString().slice(0,10);data.id=id||kind[0]+Date.now();if(!inspiration)data.category=data.primaryCategory;if(id)state[kind]=state[kind].map(item=>item.id===id?{...item,...data}:item);else state[kind].push(data);if(!await save()){state[kind]=previous;button.disabled=false;return}closeModal();redesignRender();toast(id?'Item updated':'Item saved')};
}
