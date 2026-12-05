export function operationGroups(ops) {
 const result = new Map();
 function add(type,word){result.set(type+'/'+word,{type,word});}
 const mutation={brightness:['Exposure',100],contrast:['Contrast',100],saturation:['Colour shift',100],temperature:['Colour shift',0],tint:['Colour shift',0],tone:['Colour shift','Original'],pixelScale:['Pixelation',100],resolution:['Resolution change',100],noise:['Noise',0],opacity:['Opacity',100]};
 for(const [key,[word,neutral]] of Object.entries(mutation))if(key in ops && ops[key]!==neutral)add('initiative',word);
 if(ops.clarity<0)add('initiative','Blur');
 if(ops.clarity>0)add('initiative','Sharpening');
 if((ops.cropWidth??100)!==100 || (ops.cropHeight??100)!==100)add('research','Cropping');
 if(Number(ops.rotate||0)%360)add('research','Rotation');
 for(const mark of ops.marks||[]){const word={Text:'Annotation',Freehand:'Handwriting',Eraser:'Annotation Removal'}[mark.tool];if(word)add('editing',word);}
 return [...result.values()];
}
