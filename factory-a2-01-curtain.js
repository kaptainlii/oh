// Original A2–01 closed curtain. The existing latch, guides, roller motors,
// labels, bottom seal and open A2–02 geometry are deliberately outside this file.
const payload='WgAQAhCRAACE+WxwZ8aUAACD+Xp9dAAAAAB5+XV5bzprAACD+Xt/dfBuAACE+W5xaRCRQADu+G5xaMaUQADt+Ht/dQAAQADj+Hd6cTprQADt+HyAdvBuQADu+G9zahCRjwAw+HBzasaUjwAv+H6BeAAAjwAl+Hl9czprjwAv+H+DefBujwAw+HJ1bBCR9QAw+HB0a8aU9QAv+H6CeAAA9QAl+Hl9czpr9QAv+H+DefBu9QAw+HJ1bBCRmAGA+GxwZ8aUmAF/+Hp9dAAAmAF1+HV5bzprmAF/+Ht+dfBumAGA+G5xaRCR1ASA+GxvZ8aU1AR/+Hp9dAAA1AR1+HV4bzpr1AR/+Ht+dfBu1ASA+G5xaBCRvwUw+HF0a8aUvwUv+H+CeQAAvwUl+Hp9dDprvwUv+ICDevBuvwUw+HN2bRCRagbQ+G1wZ8aUagbP+Hp+dAAAagbF+HZ5cDpragbP+Hx/dvBuagbQ+G9yaRCRvwaE+WxvZ8aUvwaD+Xp9dAAAvwZ5+XV4bzprvwaD+Xt+dfBuvwaE+W5xaBCRAAAE/GxwZ8aUAAAF/Hp9dAAAAAAP/HV5bzprAAAF/Ht/dfBuAAAE/G5xaRCRQACa/G5xaMaUQACb/Ht/dQAAQACl/Hd6cTprQACb/HyAdvBuQACa/G9zahCRjwBY/XBzasaUjwBZ/X6BeAAAjwBj/Xl9czprjwBZ/X+DefBujwBY/XJ1bBCR9QBY/XB0a8aU9QBZ/X6CeAAA9QBj/Xl9czpr9QBZ/X+DefBu9QBY/XJ1bBCRmAEI/WxwZ8aUmAEJ/Xp9dAAAmAET/XV5bzprmAEJ/Xt+dfBumAEI/W5xaRCR1AQI/WxvZ8aU1AQJ/Xp9dAAA1AQT/XV4bzpr1AQJ/Xt+dfBu1AQI/W5xaBCRvwVY/XF0a8aUvwVZ/X+CeQAAvwVj/Xp9dDprvwVZ/YCDevBuvwVY/XN2bRCRaga4/G1wZ8aUaga5/Hp+dAAAagbD/HZ5cDpraga5/Hx/dvBuaga4/G9yaRCRvwYE/GxvZ8aUvwYF/Hp9dAAAvwYP/HV4bzprvwYF/Ht+dfBuvwYE/G5xaAUABgABAAUAAQAAAAYABwACAAYAAgABAAcACAADAAcAAwACAAgACQAEAAgABAADAAoACwAGAAoABgAFAAsADAAHAAsABwAGAAwADQAIAAwACAAHAA0ADgAJAA0ACQAIAA8AEAALAA8ACwAKABAAEQAMABAADAALABEAEgANABEADQAMABIAEwAOABIADgANABQAFQAQABQAEAAPABUAFgARABUAEQAQABYAFwASABYAEgARABcAGAATABcAEwASABkAGgAVABkAFQAUABoAGwAWABoAFgAVABsAHAAXABsAFwAWABwAHQAYABwAGAAXAB4AHwAaAB4AGgAZAB8AIAAbAB8AGwAaACAAIQAcACAAHAAbACEAIgAdACEAHQAcACMAJAAfACMAHwAeACQAJQAgACQAIAAfACUAJgAhACUAIQAgACYAJwAiACYAIgAhACgAKQAkACgAJAAjACkAKgAlACkAJQAkACoAKwAmACoAJgAlACsALAAnACsAJwAmAC0ALgAzAC0AMwAyAC4ALwA0AC4ANAAzAC8AMAA1AC8ANQA0ADAAMQA2ADAANgA1ADIAMwA4ADIAOAA3ADMANAA5ADMAOQA4ADQANQA6ADQAOgA5ADUANgA7ADUAOwA6ADcAOAA9ADcAPQA8ADgAOQA+ADgAPgA9ADkAOgA/ADkAPwA+ADoAOwBAADoAQAA/ADwAPQBCADwAQgBBAD0APgBDAD0AQwBCAD4APwBEAD4ARABDAD8AQABFAD8ARQBEAEEAQgBHAEEARwBGAEIAQwBIAEIASABHAEMARABJAEMASQBIAEQARQBKAEQASgBJAEYARwBMAEYATABLAEcASABNAEcATQBMAEgASQBOAEgATgBNAEkASgBPAEkATwBOAEsATABRAEsAUQBQAEwATQBSAEwAUgBRAE0ATgBTAE0AUwBSAE4ATwBUAE4AVABTAFAAUQBWAFAAVgBVAFEAUgBXAFEAVwBWAFIAUwBYAFIAWABXAFMAVABZAFMAWQBYAAAABQAyAAAAMgAtAAQAMQA2AAQANgAJAAUACgA3AAUANwAyAAkANgA7AAkAOwAOAAoADwA8AAoAPAA3AA4AOwBAAA4AQAATAA8AFABBAA8AQQA8ABMAQABFABMARQAYABQAGQBGABQARgBBABgARQBKABgASgAdABkAHgBLABkASwBGAB0ASgBPAB0ATwAiAB4AIwBQAB4AUABLACIATwBUACIAVAAnACMAKABVACMAVQBQACcAVABZACcAWQAsAAAAAQAuAAAALgAtAAEAAgAvAAEALwAuAAIAAwAwAAIAMAAvAAMABAAxAAMAMQAwACgAVQBWACgAVgApACkAVgBXACkAVwAqACoAVwBYACoAWAArACsAWABZACsAWQAsAA==';
const bins=new WeakMap();
const pitch=4.82/28,lockedProfile=pitch+.00055;
export function addA201Curtain(T,shape,x,z){
 let part=bins.get(shape);
 if(!part){
  const b=Uint8Array.from(atob(payload),c=>c.charCodeAt(0)),d=new DataView(b.buffer);
  const n=d.getUint16(0,true),m=d.getUint16(2,true),p=new Float32Array(n*3),c=new Float32Array(n*3);
  if(4+9*n+2*m!==b.length)throw new Error('Bad A2–01 rolled curtain mesh');
  for(let j=0;j<n;j++){
   const t=4+9*j;
   for(let k=0;k<3;k++){
    p[3*j+k]=d.getInt16(t+2*k,true)/10000;
    c[3*j+k]=d.getUint8(t+6+k)/255;
   }
   // Preserve joint continuity exactly after millimetre-friendly packing.
   if(d.getInt16(t+2,true)===Math.round(lockedProfile*10000))p[3*j+1]=lockedProfile;
  }
  const ix=new Uint16Array(m);
  for(let j=0;j<m;j++)ix[j]=d.getUint16(4+9*n+2*j,true);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('color',new T.BufferAttribute(c,3));
  g.setIndex(new T.BufferAttribute(ix,1));g.computeVertexNormals();g.computeBoundingSphere();
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.46,roughness:.43,envMapIntensity:.87});
  mat.name=g.name='A2-01 Curtain / satin galvanized skin';
  part=[g,mat];bins.set(shape,part);
 }
 for(let j=0;j<28;j++)shape(part[0],x,j*pitch,z,1,j===27?pitch/lockedProfile:1,1,part[1]);
}
