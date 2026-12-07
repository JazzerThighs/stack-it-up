// A view can contribute to another view's silhouette without joining two
// separate sets in its own cube. Only the group's own packets paint color.
export function outlineGroups(packets,sceneOutlines=packets){
  const layers=new Map();
  for(const p of packets){
    const layer=p.outlineLayer??p.owner;
    if(!layers.has(layer))layers.set(layer,new Map());
    const groups=layers.get(layer);
    const key=p.wire.merge?'merged':p.shape??p.target;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(p);
  }
  const result=[];
  for(const [layer,groups] of layers){
    const peers=sceneOutlines.filter(p=>p.wire.mergeLayers && (p.outlineLayer??p.owner)!==layer);
    for(const group of groups.values())result.push({group,peers:group[0].wire.mergeLayers?peers:[]});
  }
  return result;
}

/** Reuse a depth-only silhouette mask. Its depth stays separate from scene depth
 * so transparent interiors never hide solid geometry behind the outlines. */
export class OutlineMask {
  constructor(gl){
    this.gl=gl;
    this.depth=gl.createTexture();
    this.blockers=gl.createTexture();
    this.framebuffer=gl.createFramebuffer();
  }
  render(packets,view,draw,pixelRatio,solids,sceneOutlines){
    const gl=this.gl,u=view.uniforms;
    const scene=gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
    const [, ,width,height]=gl.getParameter(gl.VIEWPORT);
    const groups=outlineGroups(packets,sceneOutlines);
    gl.activeTexture(gl.TEXTURE0+4);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.framebuffer);
    if(this.width!==width || this.height!==height){
      for(const texture of [this.depth,this.blockers]){
        gl.bindTexture(gl.TEXTURE_2D,texture);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,width,height,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
      }
      this.width=width;this.height=height;
    }
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.blockers,0);
    gl.drawBuffers([gl.NONE]);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(u.outlineMode,1);
    for(const p of solids)draw(p);
    gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.depth,0);
    gl.bindTexture(gl.TEXTURE_2D,this.blockers);
    gl.activeTexture(gl.TEXTURE0+3);
    for(const {group,peers} of groups){
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,this.framebuffer);
      gl.bindTexture(gl.TEXTURE_2D,null);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.uniform1i(u.outlineMode,1);
      for(const p of group)draw(p);
      for(const p of peers)draw(p);

      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,scene);
      gl.bindTexture(gl.TEXTURE_2D,this.depth);
      gl.enable(gl.BLEND);
      // Use the scene blend factors, including its coverage alpha.
      gl.uniform1i(u.outlineMode,2);
      for(const p of group){
        gl.uniform1f(u.outlineRadius,p.wire.width*pixelRatio*width/view.canvas.width);
        draw(p);
      }
    }
    gl.uniform1i(u.outlineMode,0);
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.activeTexture(gl.TEXTURE0+4);
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.activeTexture(gl.TEXTURE0);
  }
  destroy(){
    this.gl.deleteFramebuffer(this.framebuffer);
    this.gl.deleteTexture(this.depth);
    this.gl.deleteTexture(this.blockers);
  }
}
