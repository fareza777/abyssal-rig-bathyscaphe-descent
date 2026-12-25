import React from 'react';
import { Composition } from 'remotion';
import {
  FeatureGraphic,
  PlayShot01,
  PlayShot02,
  PlayShot03,
  PlayShot04,
  PlayShot05,
  PlayShot06,
  PlayShot07,
  PlayShot08,
} from './StoreAssets';
import { TrailerVideo } from './TrailerVideo';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      {/* Google Play Feature Graphic Banner (1024 x 500) */}
      <Composition id="FeatureGraphic" component={FeatureGraphic} durationInFrames={1} fps={30} width={1024} height={500} />

      {/* 8 Full-Hook English Google Play Store Screenshots (1080 x 1920) */}
      <Composition id="PlayShot01" component={PlayShot01} durationInFrames={1} fps={30} width={1080} height={1920} />
      <Composition id="PlayShot02" component={PlayShot02} durationInFrames={1} fps={30} width={1080} height={1920} />
      <Composition id="PlayShot03" component={PlayShot03} durationInFrames={1} fps={30} width={1080} height={1920} />
      <Composition id="PlayShot04" component={PlayShot04} durationInFrames={1} fps={30} width={1080} height={1920} />
      <Composition id="PlayShot05" component={PlayShot05} durationInFrames={1} fps={30} width={1080} height={1920} />
      <Composition id="PlayShot06" component={PlayShot06} durationInFrames={1} fps={30} width={1080} height={1920} />
      <Composition id="PlayShot07" component={PlayShot07} durationInFrames={1} fps={30} width={1080} height={1920} />
      <Composition id="PlayShot08" component={PlayShot08} durationInFrames={1} fps={30} width={1080} height={1920} />

      {/* Premium Remotion Trailers (28s @ 30fps = 840 frames) — Portrait 9:16 & Landscape 16:9 */}
      <Composition
        id="TrailerPortrait"
        component={TrailerVideo}
        durationInFrames={840}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ orientation: 'portrait' as const }}
      />
      <Composition
        id="TrailerLandscape"
        component={TrailerVideo}
        durationInFrames={840}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{ orientation: 'landscape' as const }}
      />
    </>
  );
};
