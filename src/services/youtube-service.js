function parseYoutubeUrl(value){
 if(typeof value!=='string')throw new Error('Đường dẫn YouTube không hợp lệ.');
 const text=value.trim();if(!text)return null;
 let url;try{url=new URL(text);}catch(_){throw new Error('Đường dẫn YouTube không hợp lệ.');}
 if(url.protocol!=='https:'||url.username||url.password||url.port)throw new Error('Chỉ chấp nhận đường dẫn YouTube HTTPS hợp lệ.');
 const host=url.hostname.toLowerCase();let videoId='';
 if(host==='youtu.be'){const match=url.pathname.match(/^\/([A-Za-z0-9_-]{11})\/?$/);videoId=match?.[1]||'';}
 else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(host)){
  if(url.pathname==='/watch')videoId=url.searchParams.get('v')||'';
  else {const match=url.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{11})\/?$/);videoId=match?.[1]||'';}
 }
 if(!/^[A-Za-z0-9_-]{11}$/.test(videoId))throw new Error('Chỉ hỗ trợ liên kết YouTube watch, youtu.be hoặc Shorts hợp lệ.');
 return videoId;
}
module.exports={parseYoutubeUrl};
