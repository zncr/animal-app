import { memo } from 'react';
import { Linking, View } from 'react-native';
import { WebView } from 'react-native-webview';

import type { VideoEvent, VideoProps } from './youtube';

// YouTube asks apps to identify themselves with their app id as the web origin.
const ORIGIN = 'https://org.shialectures.app';

const page = (id: string, start: number) => `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}iframe{position:absolute;inset:0;width:100%;height:100%;border:0}</style>
</head><body><div id="p"></div><script>
var send=function(o){window.ReactNativeWebView.postMessage(JSON.stringify(o))},player,timer;
var tick=function(){send({type:'time',position:player.getCurrentTime(),duration:player.getDuration()})};
function onYouTubeIframeAPIReady(){player=new YT.Player('p',{width:'100%',height:'100%',videoId:${JSON.stringify(id)},
playerVars:{playsinline:1,rel:0,start:${Math.floor(start)},origin:${JSON.stringify(ORIGIN)}},
events:{onStateChange:function(e){clearInterval(timer);
if(e.data===1){send({type:'playing'});timer=setInterval(tick,4000)}
if(e.data===2)tick();
if(e.data===0){tick();send({type:'ended'})}},
onError:function(e){send({type:'error',code:e.data})}}})}
var s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';
s.onerror=function(){send({type:'error',code:-1})};document.head.appendChild(s);
</script></body></html>`;

export const YouTubePlayer = memo(
  function YouTubePlayer({ id, start, onEvent }: VideoProps) {
    return (
      <View style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' }}>
        <WebView
          key={id}
          source={{ html: page(id, start), baseUrl: ORIGIN }}
          originWhitelist={['*']}
          allowsInlineMediaPlayback
          allowsFullscreenVideo
          scrollEnabled={false}
          style={{ backgroundColor: '#000' }}
          onMessage={(e) => {
            try {
              onEvent(JSON.parse(e.nativeEvent.data) as VideoEvent);
            } catch {}
          }}
          onOpenWindow={(e) => void Linking.openURL(e.nativeEvent.targetUrl)}
          onShouldStartLoadWithRequest={(r) => {
            const own = !r.isTopFrame || r.url.startsWith(ORIGIN) || r.url.startsWith('about:');
            if (!own) void Linking.openURL(r.url);
            return own;
          }}
        />
      </View>
    );
  },
  // The start time only matters when the video first loads.
  (a, b) => a.id === b.id && a.onEvent === b.onEvent,
);
