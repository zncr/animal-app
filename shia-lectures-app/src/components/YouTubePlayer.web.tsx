import { View } from 'react-native';

import type { VideoProps } from './youtube';

export function YouTubePlayer({ id, start }: VideoProps) {
  return (
    <View style={{ width: '100%', aspectRatio: 16 / 9, backgroundColor: '#000' }}>
      <iframe
        title="Lecture video"
        src={`https://www.youtube.com/embed/${id}?playsinline=1&rel=0&start=${Math.floor(start)}`}
        style={{ border: 0, width: '100%', height: '100%' }}
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    </View>
  );
}
