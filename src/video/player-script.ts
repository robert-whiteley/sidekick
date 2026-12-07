/**
 * The script the hidden player runs on the video page (native VideoPlayer injects it). It reads
 * what the page already knows (title, caption tracks), asks the player for its own captions and
 * reads the request the player made, draws paused frames to a canvas, and queues what it found.
 * It never calls the app: the app runs one of the named steps and drains the queue.
 *
 * Plain ES5 inside a string (it runs in the phone's browser engine, not here). No backtick and no
 * dollar-brace in it. Unverified against the live site: the player's inner names (getPlayerResponse,
 * setOption('captions', …), the timedtext request) are YouTube's and change; each step reports
 * what it found so the ladder falls through (src/video/ladder.ts).
 */
export const PLAYER_STEPS = [
  'meta',
  'consent',
  'captions',
  'transcript',
  'frames',
  'audio',
  'stopAudio',
] as const;

export type PlayerStep = (typeof PLAYER_STEPS)[number];

/** What the script queues, read back by src/video/player.ts. */
export type PlayerEvent =
  | {
      k: 'meta';
      title: string;
      author: string;
      seconds: number;
      live: boolean;
      status: string;
      reason: string;
      consent: boolean;
      ready: boolean;
      tracks: { lang: string; asr: boolean }[];
    }
  | { k: 'captions'; ok: boolean; lang?: string; body?: string }
  | { k: 'transcript'; ok: boolean; body?: string }
  | { k: 'frame'; t: number; jpg: string }
  | { k: 'frameSkip'; t: number }
  | { k: 'frameError'; e: string }
  | { k: 'framesDone'; n: number }
  | { k: 'audio'; pcm: string; at: number }
  | { k: 'audioError'; e: string }
  | { k: 'consent'; clicked: boolean };

export const PLAYER_SCRIPT = String.raw`(function(){
if(window.__skv)return;
var q=[];
function put(o){try{q.push(o)}catch(e){}}
try{var MP=HTMLMediaElement.prototype,op=MP.play;MP.play=function(){try{this.muted=true;this.volume=0}catch(e){}return op.apply(this,arguments)}}catch(e){}
function player(){return document.getElementById('movie_player')}
function video(){return document.querySelector('video')}
function resp(){var p=player();try{var r=p&&p.getPlayerResponse&&p.getPlayerResponse();if(r)return r}catch(e){}return window.ytInitialPlayerResponse||null}
function tracksOf(r){try{return r.captions.playerCaptionsTracklistRenderer.captionTracks||[]}catch(e){return[]}}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}
var api={};
api.meta=function(){
  var r=resp(),v=(r&&r.videoDetails)||{},ps=(r&&r.playabilityStatus)||{};
  put({k:'meta',title:v.title||'',author:v.author||'',seconds:+v.lengthSeconds||0,
    live:!!v.isLive||(!!v.isLiveContent&&!+v.lengthSeconds),status:ps.status||'',reason:ps.reason||'',
    consent:/^consent\./.test(location.host),ready:!!(player()&&video()),
    tracks:tracksOf(r).map(function(t){return{lang:t.languageCode||'',asr:t.kind==='asr'}})});
};
api.consent=function(){
  var f=document.querySelector('form input[name="set_eom"][value="true"]');
  if(f&&f.form){f.form.submit();put({k:'consent',clicked:true});return}
  put({k:'consent',clicked:false});
};
function captionUrlOk(u){return /^https:\/\/(www\.|m\.)?youtube\.com\/api\/timedtext(\?|$)/.test(String(u))}
function timedtextUrl(){
  var es=performance.getEntriesByType('resource');
  for(var i=es.length-1;i>=0;i--){if(captionUrlOk(es[i].name)&&/[?&]pot=/.test(es[i].name))return es[i].name}
  for(var j=es.length-1;j>=0;j--){if(captionUrlOk(es[j].name))return es[j].name}
  return null;
}
api.captions=function(){
  var p=player(),tr=tracksOf(resp());
  if(!p||!tr.length){put({k:'captions',ok:false});return}
  var pick=null;for(var i=0;i<tr.length;i++){if(tr[i].kind!=='asr'){pick=tr[i];break}}
  pick=pick||tr[0];
  try{p.loadModule('captions')}catch(e){}
  try{p.setOption('captions','track',{languageCode:pick.languageCode,kind:pick.kind||''})}catch(e){}
  (async function(){
    var url=null;
    for(var n=0;n<30&&!url;n++){await sleep(300);url=timedtextUrl()}
    if(!url){put({k:'captions',ok:false});return}
    try{
      var u=url.replace(/([?&])fmt=[^&]*/,'$1fmt=json3');
      if(!/[?&]fmt=/.test(u))u+='&fmt=json3';
      if(!captionUrlOk(u)){put({k:'captions',ok:false});return}
      var r=await fetch(u,{credentials:'omit'});
      var t=await r.text();
      put({k:'captions',ok:r.status===200&&t.length>0,lang:pick.languageCode,body:t.slice(0,1500000)});
    }catch(e){put({k:'captions',ok:false})}
  })();
};
api.transcript=function(){
  (async function(){
    try{
      var b=document.querySelector('ytd-video-description-transcript-section-renderer button, button[aria-label*="ranscript" i]');
      if(b)b.click();
      var segs=[];
      for(var n=0;n<12&&!segs.length;n++){await sleep(400);segs=document.querySelectorAll('ytd-transcript-segment-renderer')}
      var out='WEBVTT\n\n';
      for(var i=0;i<segs.length;i++){
        var ts=(segs[i].querySelector('.segment-timestamp')||{}).textContent||'';
        var tx=(segs[i].querySelector('.segment-text')||{}).textContent||'';
        var p=ts.trim().split(':').map(Number);
        var s=p.reduce(function(a,x){return a*60+(x||0)},0);
        if(tx.trim())out+=new Date(s*1000).toISOString().substr(11,8)+'.000 --> '+new Date(s*1000).toISOString().substr(11,8)+'.500\n'+tx.trim()+'\n\n';
      }
      put({k:'transcript',ok:segs.length>0,body:out});
    }catch(e){put({k:'transcript',ok:false})}
  })();
};
api.frames=function(times){
  var v=video(),p=player();
  if(!v){put({k:'frameError',e:'novideo'});return}
  try{v.pause()}catch(e){}
  try{if(p&&p.setPlaybackQualityRange)p.setPlaybackQualityRange('hd720','hd720')}catch(e){}
  var c=document.createElement('canvas'),i=0;
  function next(){
    if(i>=times.length){put({k:'framesDone',n:i});return}
    var t=times[i++],done=false;
    var to=setTimeout(function(){if(!done){done=true;v.removeEventListener('seeked',onS);put({k:'frameSkip',t:t});next()}},7000);
    function onS(){
      if(done)return;done=true;clearTimeout(to);v.removeEventListener('seeked',onS);
      setTimeout(function(){
        try{
          var w=v.videoWidth,h=v.videoHeight;
          if(!w||!h){put({k:'frameSkip',t:t});return next()}
          var s=Math.min(1,1024/Math.max(w,h));
          c.width=Math.round(w*s);c.height=Math.round(h*s);
          c.getContext('2d').drawImage(v,0,0,c.width,c.height);
          put({k:'frame',t:t,jpg:c.toDataURL('image/jpeg',0.8).split(',')[1]});
        }catch(e){put({k:'frameError',e:String((e&&e.name)||e)});i=times.length}
        next();
      },450);
    }
    v.addEventListener('seeked',onS);
    v.currentTime=t;
  }
  next();
};
var ac=null;
api.audio=function(from){
  var v=video();
  if(!v||!v.captureStream){put({k:'audioError',e:'nocapture'});return}
  try{
    ac=new (window.AudioContext||window.webkitAudioContext)({sampleRate:16000});
    var src=ac.createMediaStreamSource(v.captureStream());
    var proc=ac.createScriptProcessor(4096,1,1),zero=ac.createGain();zero.gain.value=0;
    var buf=[],n=0,at=+from||0;
    proc.onaudioprocess=function(e){
      var d=e.inputBuffer.getChannelData(0),b=new Int16Array(d.length);
      for(var i=0;i<d.length;i++){var x=Math.max(-1,Math.min(1,d[i]));b[i]=x<0?x*32768:x*32767}
      buf.push(b);n+=b.length;
      if(n>=80000){
        var all=new Int16Array(n),o=0;for(var j=0;j<buf.length;j++){all.set(buf[j],o);o+=buf[j].length}
        var bin='',u8=new Uint8Array(all.buffer);
        for(var k=0;k<u8.length;k+=8192)bin+=String.fromCharCode.apply(null,u8.subarray(k,k+8192));
        put({k:'audio',pcm:btoa(bin),at:at});at+=n/16000;buf=[];n=0;
      }
    };
    src.connect(proc);proc.connect(zero);zero.connect(ac.destination);
    v.playbackRate=2;v.currentTime=at;v.play();
  }catch(e){put({k:'audioError',e:String((e&&e.name)||e)})}
};
api.stopAudio=function(){try{var v=video();if(v)v.pause();if(ac)ac.close()}catch(e){}ac=null};
api.drain=function(){
  var out=[],n=0;
  while(q.length&&n<700000){var s=JSON.stringify(q.shift());out.push(s);n+=s.length}
  return '['+out.join(',')+']';
};
window.__skv=api;
})();`;
