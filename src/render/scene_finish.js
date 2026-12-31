// Work in linear HDR before OutputPass, then composite the glow into the
// existing display-space color grade. No full-resolution bloom pyramid.
export function createSoftGlow(T, ShaderPass) {
  const target = () => new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const bright = target(), blurred = target();
  const vertexShader = `
    varying vec2 vUv;
    void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
  `;
  function filter(body) {
    const pass = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, stepUV: { value: new T.Vector2() } },
      vertexShader,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tDiffuse;
        uniform vec2 stepUV;
        void main() {
          vec2 dx=vec2(stepUV.x,0.), dy=vec2(0.,stepUV.y);
          ${body}
          gl_FragColor=vec4(c,1.);
        }`,
    });
    pass.material.depthTest = pass.material.depthWrite = false;
    return pass;
  }
  const extract = filter(`
    vec3 c=(texture2D(tDiffuse,vUv+dx+dy).rgb + texture2D(tDiffuse,vUv+dx-dy).rgb +
            texture2D(tDiffuse,vUv-dx+dy).rgb + texture2D(tDiffuse,vUv-dx-dy).rgb)*.25;
    float lum=dot(c,vec3(.2126,.7152,.0722));
    c=c*smoothstep(.68,1.75,lum)/(1.+lum*.46);
  `);
  const blur = filter(`
    vec3 c=texture2D(tDiffuse,vUv).rgb*.2;
    c+=(texture2D(tDiffuse,vUv+dx).rgb+texture2D(tDiffuse,vUv-dx).rgb+
        texture2D(tDiffuse,vUv+dy).rgb+texture2D(tDiffuse,vUv-dy).rgb)*.125;
    dx*=.9;dy*=.9;
    c+=(texture2D(tDiffuse,vUv+dx+dy).rgb+texture2D(tDiffuse,vUv-dx+dy).rgb+
        texture2D(tDiffuse,vUv+dx-dy).rgb+texture2D(tDiffuse,vUv-dx-dy).rgb)*.075;
  `);
  return {
    enabled: false, needsSwap: false, texture: blurred.texture,
    setSize(w, h) {
      const x = Math.max(1, Math.round(w / 4)), y = Math.max(1, Math.round(h / 4));
      bright.setSize(x, y);
      blurred.setSize(x, y);
      extract.uniforms.stepUV.value.set(.25 / x, .25 / y);
      blur.uniforms.stepUV.value.set(1.45 / x, 1.45 / y);
    },
    render(renderer, write, read) {
      extract.render(renderer, bright, read);
      blur.render(renderer, blurred, bright);
    },
    dispose() {
      extract.dispose();
      blur.dispose();
      bright.dispose();
      blurred.dispose();
    },
  };
}

// Run only the final pass at display resolution. Smooth along diagonal
// silhouettes while retaining fine color detail and avoiding bright halos.
export const finishShader = `
  uniform sampler2D tDiffuse, glowMap;
  uniform float sat,con,vig,sharp,glow,edgeAA;
  uniform vec2 texel;
  varying vec2 vUv;
  float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
  void main(){
    vec4 c=texture2D(tDiffuse,vUv);
    if(sharp>.001 || edgeAA>.5){
      vec2 dx=vec2(texel.x,0.), dy=vec2(0.,texel.y);
      vec3 n=texture2D(tDiffuse,vUv+dy).rgb, s=texture2D(tDiffuse,vUv-dy).rgb;
      vec3 e=texture2D(tDiffuse,vUv+dx).rgb, w=texture2D(tDiffuse,vUv-dx).rgb;
      vec3 avg=(n+s+e+w)*.25;
      vec3 lo=min(c.rgb,min(min(n,s),min(e,w)));
      vec3 hi=max(c.rgb,max(max(n,s),max(e,w)));
      vec3 span=hi-lo;
      float contrast=max(max(span.r,span.g),span.b);
      if(edgeAA>.5){
        float edge=smoothstep(.075,.42,contrast);
        if(edge>.001){
          vec2 axis=vec2(luma(n-s),luma(w-e));
          vec2 off=axis*(.68/max(.08,max(abs(axis.x),abs(axis.y))))*texel;
          vec3 along=(texture2D(tDiffuse,vUv-off).rgb+texture2D(tDiffuse,vUv+off).rgb)*.5;
          c.rgb=mix(c.rgb,clamp(along,lo,hi),edge*.57);
          c.rgb=mix(c.rgb,avg,.065*edge);
        }
        vec3 fine=(c.rgb-avg)*(sharp*1.32*(1.-edge*.88));
        c.rgb=clamp(c.rgb+fine,lo-.012,hi+.012);
      }else{
        float adapt=1.-smoothstep(.42,.94,contrast)*.44;
        c.rgb=clamp(c.rgb+clamp((c.rgb-avg)*(sharp*adapt),-.13,.13),0.,1.);
      }
    }
    if(glow>.001) c.rgb+=texture2D(glowMap,vUv).rgb*glow*(1.-c.rgb);
    float l0=luma(c.rgb);
    float shM=1.-smoothstep(.08,.48,l0), hiM=smoothstep(.55,.96,l0);
    c.rgb+=vec3(-.007,.003,.017)*shM+vec3(.014,.009,-.008)*hiM;
    float l=luma(c.rgb);
    c.rgb=mix(vec3(l),c.rgb,sat);
    c.rgb=(c.rgb-.5)*con+.5;
    c.rgb*=1.-smoothstep(.44,.98,distance(vUv,vec2(.5)))*vig;
    gl_FragColor=clamp(c,0.,1.);
  }
`;
