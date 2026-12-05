window.displayPhoto=(photo,layer)=>{
 const src=photo?.src||'';
 return /^archive\/(modern|china|selected|photos|sky|landscape)\/[\w.-]+\.jpg$/i.test(src)
  ? 'display/'+layer+'/'+src.replace(/\.jpg$/i,'.webp') : src;
};

// Older circulation studies may insert a video after a node is opened.
function prepareVideo(video){
 const source=video.getAttribute('src') || video.querySelector('source')?.getAttribute('src');
 const match=source?.match(/(?:propagation-assets\/m|display\/video)\/([a-f0-9]{16})\.(?:mov|mp4)$/i);
 if(!match)return;
 video.preload='none';
 video.poster='/zlj-v1-5/display/video/'+match[1]+'.jpg';
}
new MutationObserver(records=>{
 for(const r of records)for(const n of r.addedNodes){
  if(n.nodeType!==1)continue;
  if(n.matches('video'))prepareVideo(n);
  else if(n.matches('source')&&n.parentElement?.matches('video'))prepareVideo(n.parentElement);
  else n.querySelectorAll('video').forEach(prepareVideo);
 }
}).observe(document.documentElement,{childList:true,subtree:true});
