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
    c=c*smoothstep(.84,1.85,lum)/(1.+lum*.46);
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

// Derive short-range ambient occlusion from the scene's resolved depth.
// Reconstruct view-space positions with the current projection (photo mode,
// flight and realm transitions all change it). No second geometry pass.
export function createOcclusion(T, ShaderPass, camera, target) {
  const depth = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const buffer = new T.WebGLRenderTarget(1, 1, {
    format: T.RGFormat, type: T.HalfFloatType, depthBuffer: false,
    minFilter: T.LinearFilter, magFilter: T.LinearFilter,
  });
  const pass = new ShaderPass({
    uniforms: {
      sceneDepth: { value: null }, clipRange: { value: new T.Vector2() },
      invLens: { value: new T.Vector2() }, pixel: { value: new T.Vector2() },
    },
    vertexShader: `
      varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D sceneDepth;
      uniform vec2 clipRange, invLens, pixel;
      vec3 positionAt(vec2 uv) {
        uv=(floor(uv/pixel+.001)+.5)*pixel;
        float d=texture2D(sceneDepth,uv).r;
        float z=clipRange.x/mix(1.,clipRange.y,d);
        return vec3((uv*2.-1.)*invLens,-1.)*z;
      }
      vec3 tangentAt(vec3 p,vec2 offset){
        vec3 a=positionAt(vUv+offset)-p, b=p-positionAt(vUv-offset);
        return abs(a.z)<abs(b.z)?a:b;
      }
      void main(){
        vec3 p=positionAt(vUv);
        float z=-p.z;
        if(z>45.){gl_FragColor=vec4(0.,z,0.,1.);return;}
        vec3 dx=tangentAt(p,vec2(pixel.x,0.)),dy=tangentAt(p,vec2(0.,pixel.y));
        vec3 n=cross(dx,dy);
        n*=inversesqrt(max(1.e-18,dot(n,n)));
        vec3 viewDir=-p*inversesqrt(max(1.e-6,dot(p,p)));
        float ndv=max(dot(n,viewDir),0.);
        float grazingFade=smoothstep(.06,.28,ndv);
        if(grazingFade<.001){gl_FragColor=vec4(0.,z,0.,1.);return;}
        float angle=6.283185*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        vec2 ray=vec2(cos(angle),sin(angle));
        float radius=clamp(.085+z*.018,.14,.58);
        float bias=mix(.22,.14,smoothstep(.10,.45,ndv));
        vec2 extent=.5*radius/(invLens*z);
        float occ=0.;
        for(int i=0;i<12;i++){
          float t=(float(i)+.65)/12.;
          vec2 uv=vUv+ray*extent*(.06+.94*t*t);
          if(uv.x>=0.&&uv.x<=1.&&uv.y>=0.&&uv.y<=1.){
            vec3 v=positionAt(uv)-p;
            float d2=dot(v,v);
            float a=dot(n,v)*inversesqrt(max(.0000001,d2));
            occ+=max(a-bias,0.)*max(0.,1.-d2/(radius*radius));
          }
          ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
        }
        float shade=min(occ*.105,.38)*grazingFade*(1.-smoothstep(26.,45.,z));
        gl_FragColor=vec4(shade,z,0.,1.);
      }
    `,
  });
  pass.material.depthTest = pass.material.depthWrite = false;
  const uniforms = {
    sceneDepth: pass.uniforms.sceneDepth, clipRange: pass.uniforms.clipRange,
    aoMap: { value: null }, aoEnabled: { value: false },
  };
  return {
    enabled: false, needsSwap: false, uniforms,
    configure(enabled, samples) {
      if (enabled !== this.enabled || samples !== target.samples) {
        target.dispose();
        target.depthTexture = enabled ? depth : null;
        target.samples = samples;
        this.enabled = uniforms.aoEnabled.value = enabled;
        uniforms.sceneDepth.value = target.depthTexture;
        uniforms.aoMap.value = enabled ? buffer.texture : null;
        if (!enabled) buffer.dispose();
      }
    },
    setSize(w, h) {
      const width = Math.max(1, Math.floor(w)), height = Math.max(1, Math.floor(h));
      pass.uniforms.pixel.value.set(1 / width, 1 / height);
      buffer.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    },
    render(renderer, write, read) {
      const lens = camera.projectionMatrix.elements;
      pass.uniforms.invLens.value.set(1 / lens[0], 1 / lens[5]);
      uniforms.clipRange.value.set(camera.near, camera.near / camera.far);
      pass.render(renderer, buffer, read);
    },
    dispose() { pass.dispose(); buffer.dispose(); depth.dispose(); },
  };
}

// Run only the final pass at display resolution. Smooth along diagonal
// silhouettes while retaining fine color detail and avoiding bright halos.
export const finishShader = `
  uniform sampler2D tDiffuse, glowMap;
  uniform sampler2D aoMap,sceneDepth;
  uniform vec2 clipRange;
  uniform bool aoEnabled;
  uniform float sat,con,vig,sharp,glow,edgeAA;
  uniform vec2 texel;
  varying vec2 vUv;
  float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}
  // Reject samples on the opposite side of a silhouette when upscaling.
  float contactShade(){
    float z=clipRange.x/mix(1.,clipRange.y,texture2D(sceneDepth,vUv).r);
    if(z>45.)return 0.;
    vec2 sum=vec2(0.,.035);
    vec2 size=vec2(textureSize(aoMap,0));
    vec2 base=floor(vUv*size-.5)+.5;
    for(int j=0;j<2;j++)for(int i=0;i<2;i++){
      vec2 p=base+vec2(float(i),float(j));
      vec2 tap=texture2D(aoMap,p/size).rg;
      float dz=(tap.g-z)/(.03+.010*z);
      vec2 weight=1.-abs(p-vUv*size);
      float w=weight.x*weight.y/(1.+dz*dz);
      sum+=vec2(tap.r,1.)*w;
    }
    return clamp(sum.x/sum.y,0.,.38)*(1.-smoothstep(32.,45.,z));
  }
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
          c.rgb=mix(c.rgb,clamp(along,lo,hi),edge*.35);
          float thin=smoothstep(.22,.7,abs(luma(c.rgb-avg))/max(contrast,1e-4));
          c.rgb=mix(c.rgb,avg,thin*edge*.08);
        }
      }
      if(sharp>.001){
        // Luma-preserving FidelityFX-style Contrast-Adaptive Sharpening (CAS).
        // Keeps ground/stone/fabric/hair crisp while avoiding dark halos around ink outlines.
        float lC=luma(c.rgb);
        float lN=luma(n), lS=luma(s), lE=luma(e), lW=luma(w);
        float lLo=min(lC,min(min(lN,lS),min(lE,lW)));
        float lHi=max(lC,max(max(lN,lS),max(lE,lW)));
        float amp=sqrt(max(clamp(min(lLo,1.-lHi)/max(lHi,1e-4),0.,1.),1e-4));
        float casW=max(-.19,-min(sharp,1.2)*mix(.24,.06,smoothstep(.25,.72,contrast))*mix(.6,1.,amp));
        float lSharp=(lC+casW*(lN+lS+lE+lW))/(1.+4.*casW);
        float deltaL=clamp(lSharp-lC,-.11,.11);
        c.rgb=clamp(c.rgb+deltaL,lo-.015,hi+.015);
      }
    }
    if(aoEnabled)c.rgb*=1.-contactShade()*vec3(.72,.66,.56);
    if(glow>.001) c.rgb+=texture2D(glowMap,vUv).rgb*glow*(1.-c.rgb);
    float l0=luma(c.rgb);
    float shM=1.-smoothstep(.08,.48,l0), hiM=smoothstep(.55,.96,l0);
    c.rgb+=vec3(-.007,.003,.017)*shM+vec3(.014,.009,-.008)*hiM;
    float l=luma(c.rgb);
    c.rgb=mix(vec3(l),c.rgb,sat);
    c.rgb=(c.rgb-.5)*con+.5;
    c.rgb*=1.-smoothstep(.55,1.15,distance(vUv,vec2(.5)))*vig;
    gl_FragColor=clamp(c,0.,1.);
  }
`;
