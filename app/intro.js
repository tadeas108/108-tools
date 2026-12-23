'use strict';
// Start screen: a real depth map of a small ray-marched colonnade (white = near, black = far).
{
  const c = document.getElementById('intro'), g = c.getContext('webgl2', { antialias: false });
  let on = !!g, raf = 0;
  DM.intro = { stop() { on = false; cancelAnimationFrame(raf); c.remove(); } };
  if (g) {
    const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, '#version 300 es\nprecision highp float;' + s); g.compileShader(x); g.attachShader(p, x); }, p = g.createProgram();
    sh(g.VERTEX_SHADER, 'void main(){gl_Position=vec4(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.,0,1);}');
    sh(g.FRAGMENT_SHADER, `uniform vec2 s; uniform float t; out vec4 o;
      float m(vec3 p){ vec3 q=vec3(abs(p.x)-2.3,p.y,mod(p.z,3.4)-1.7); float a=length(q.xz)-.34-.05*smoothstep(.0,.0,q.y);
        a=min(a,max(abs(q.x)-.5,max(abs(q.z)-.5,abs(p.y+1.25)-.16))); a=min(a,max(abs(q.x)-.5,max(abs(q.z)-.5,abs(p.y-1.5)-.14)));
        float v=max(1.15-length(vec2(q.x*0.+abs(q.z)-1.7,p.y-1.6)),max(abs(q.x)-.42,1.6-p.y)); a=min(a,v);
        a=min(a,4.4-abs(p.x)); return min(a,min(p.y+1.4,2.9-p.y)); }
      void main(){ vec2 u=(gl_FragCoord.xy*2.-s)/s.y; vec3 r=vec3(sin(t*.11)*.5,.05+sin(t*.17)*.12,t*.55),d=normalize(vec3(u.x+sin(t*.09)*.22,u.y*.95,1.5)); float z=0.;
        for(int i=0;i<90;i++){ float h=m(r+d*z); if(h<.002*z||z>45.)break; z+=h*.9; }
        float v=clamp((1./(z*d.z)-.02)*1.9,0.,1.); v=pow(v,.75); o=vec4(vec3(v)+(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.,1); }`);
    g.linkProgram(p); g.useProgram(p); const still = matchMedia('(prefers-reduced-motion: reduce)').matches, U = n => g.getUniformLocation(p, n); let last = 0;
    const tick = n => { if (!on) return; if (n - last > 30) { last = n; const k = Math.min(1, 1100 / c.clientWidth); c.width = c.clientWidth * k; c.height = c.clientHeight * k; g.viewport(0, 0, c.width, c.height); g.uniform2f(U('s'), c.width, c.height); g.uniform1f(U('t'), still ? 4 : 4 + n / 1000); g.drawArrays(g.TRIANGLES, 0, 3); } if (!still) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); if (still) addEventListener('resize', () => { last = 0; tick(1e9); });
  }
}
