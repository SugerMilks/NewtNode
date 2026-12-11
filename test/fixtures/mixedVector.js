import sharp from "sharp";

export async function mixedVectorFixture(format = "png") {
  const image = await sharp({ create: { width: 24, height: 24, channels: 4, background: "#14b8c8" } })[format]().toBuffer();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160" viewBox="0 0 240 160">
    <defs><style>@import url('https://fonts.googleapis.com/css2?family=Syne:wght@700');</style>
      <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceGraphic" stdDeviation="1" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      <g id="lettering"><text x="130" y="50" font-size="20" font-family="sans-serif">STUDIO</text></g>
    </defs>
    <image id="photo" x="20" y="20" width="80" height="80" href="data:image/${format};base64,${image.toString("base64")}"/>
    <rect id="accent" x="130" y="80" width="70" height="30" fill="#efc835"/>
    <use id="headline" href="#lettering" fill="#efc835" text-rendering="geometricPrecision" filter="url(#glow)"/>
  </svg>`;
}
