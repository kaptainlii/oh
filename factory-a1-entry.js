// A1 entrance: original folded aluminium weather canopy, physically modeled.
// The opaque fascia and shade surfaces use the same Hall lighting, no HUD glow.
export function addMillFascia({panel:F},h,u,bay){
  const width=bay-.82;
  // Set the new folded shadow band above the existing high windows, never on them.
  F(u,h-1.30,.214,width,.671,.351,'#344b58');
  F(u,h-1.025,.414,width,.132,.441,'#a0adb0');
  F(u,h-1.59,.352,width,.077,.286,'#22414b');
  F(u,h-1.402,.401,width-.064,.053,.083,'#627b82');
  for(const s of [-1,1]){
    F(u+s*(width/2-.068),h-1.30,.409,.062,.527,.110,'#91a1a4');
  }
}
export function addMillPortal(T,api,x,y,z,width,angle){
  const section=(coords,w,name)=>{
    const shape=new T.Shape();
    coords.forEach(([depth,rise],i)=>{if(i===0)shape.moveTo(depth,rise);else shape.lineTo(depth,rise);});
    shape.closePath();
    const g=new T.ExtrudeGeometry(shape,{depth:w,steps:1,bevelEnabled:false});
    g.translate(0,0,-w/2).rotateY(-Math.PI/2);
    // Rotation maps section x to positive local z and extrusion to width.
    g.name='A1 portal / '+name; g.computeBoundingSphere(); return g;
  };
  const {shape,box,beam}=api,s=Math.sin(angle),c=Math.cos(angle);
  const W=width-.41;
  const add=(g,m)=>shape(g,x,y,z,1,1,1,m,0,angle);
  // Main folded tray: broad shallow nose, inward-sloping soffit and deep reveals.
  add(section([[.30,.38],[1.69,.33],[2.73,.065],[2.91,.008],[2.91,-.028],[2.68,-.045],
    [1.16,.09],[.30,.20]],W,'folded roof'),'#52626c');
  add(section([[.33,.182],[1.16,.072],[2.68,-.059],[2.73,-.045],[2.68,-.005],[1.16,.134],[.33,.233]],
    W-.16,'shadowed soffit'),'#293740');
  add(section([[2.681,-.044],[2.913,-.028],[2.916,.029],[2.73,.091],[2.705,.071]],
    W+.075,'returned metal edge'),'#9ca7a7');
  // Frame supports are recessed out of the doorway and leave its sign legible.
  const X=(u,t)=>x+c*u+s*t,Z=(u,t)=>z-s*u+c*t;
  for(const sign of [-1,1]){
    const u=sign*(W/2-.31),sz=.42,ez=1.84;
    box(X(u,sz),y+.292,Z(u,sz),.19,.293,.114,'#2a343a',0,angle);
    beam(X(u,sz),y+.19,Z(u,sz),X(u,ez),y+.034,Z(u,ez),.067,'#42525d');
    box(X(sign*(W/2-.48),1.06),y+.171,Z(sign*(W/2-.48),1.06),.031,.115,1.47,'#65727a',0,angle);
    // Slender, recessed opal fittings just behind the nose, not illuminated text.
    const at=sign*W*.247;
    box(X(at,2.34),y-.028,Z(at,2.34),W*.34,.039,.115,'#242d31',0,angle);
    box(X(at,2.34),y-.051,Z(at,2.34),W*.322,.014,.059,'#bebdb3',0,angle);
  }
}
