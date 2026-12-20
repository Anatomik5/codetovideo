import React from "react";
import { Composition } from "remotion";
import { defaultDirectorProps, DynamicDemoScene, type DirectorProps } from "./DynamicDemoScene";
import { PromoScene } from "./PromoScene";
import { videoSize } from "./video-size";

const metadata = (promo: boolean) => ({props}: {props: DirectorProps}) => {
  const fps = Number(props.fps) || defaultDirectorProps.fps;
  const used = Number(props.uiUsedSec) || Number(props.uiDurationSec) || defaultDirectorProps.uiUsedSec;
  const intro = Number(props.introSec) || defaultDirectorProps.introSec;
  const outro = Number(props.outroSec) || defaultDirectorProps.outroSec;
  return {
    fps,
    durationInFrames: Math.max(1, Math.round((used + intro + outro) * fps)),
    ...videoSize(Number(props.outHeight), promo ? props.aspect : "16:9"),
  };
};

export const RemotionRoot: React.FC = () => {
  const defaults = {
    durationInFrames: defaultDirectorProps.durationInFrames,
    fps: defaultDirectorProps.fps,
    width: 1280, height: 720,
    defaultProps: defaultDirectorProps,
  };
  return (
    <>
      <Composition {...defaults} id="DemoScene" component={DynamicDemoScene} calculateMetadata={metadata(false)} />
      <Composition {...defaults} id="PromoScene" component={PromoScene} calculateMetadata={metadata(true)} />
    </>
  );
};
