const {colors}=require('../mobile/src/constants/design-tokens.json');
// The type scale and corners of the v2 web app (packages/frontend/src/styles/index.css).
// Corners are square in v2: only pills and avatars are round, so no other radius exists here.
const step=(size,lineHeight)=>[`${size}px`,{lineHeight:`${lineHeight}px`,letterSpacing:'-0.02em'}];
module.exports={content:['./src/**/*.{ts,tsx}','../mobile/src/**/*.{ts,tsx}'],theme:{borderRadius:{none:'0',full:'9999px'},fontSize:{'2xs':step(10,14),xs:step(12,16),sm:step(14,20),base:step(16,24),lg:step(18,26),xl:step(20,28),'2xl':step(24,32),'3xl':step(30,36),'4xl':step(36,44),'5xl':step(48,56)},extend:{colors:{...colors,border:'#DDDDDD'},fontFamily:{inter:['Inter','sans-serif'],'inter-medium':['Inter','sans-serif'],'inter-semibold':['Inter','sans-serif'],'inter-bold':['Inter','sans-serif'],'inter-extrabold':['Inter','sans-serif'],'heading-semibold':['Archivo','sans-serif'],'heading-bold':['Archivo','sans-serif']}}},plugins:[]};
