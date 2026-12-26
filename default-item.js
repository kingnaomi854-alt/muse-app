const necklaceImage='assets/image-removebg-preview(18).png';
if(!state.wishlist.some(item=>item.image===necklaceImage)){
  state.wishlist.push({id:'w-tiffany-heart',name:'Tiffany Heart Necklace',brand:'Tiffany & Co.',category:'Jewellery',primaryCategory:'Jewellery',subcategory:'Necklaces',price:0,priority:'want',status:'Want',date:'2026-08-24',notes:'',link:'',store:'',tags:[],image:necklaceImage});
  save();
}
