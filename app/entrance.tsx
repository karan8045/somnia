import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Compass, Orbit, MoveUpRight } from "lucide-react";
import { prefs } from "./client";

export function Entrance() {
  const stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const [enter, set] = useState(false),
    router = useRouter(),
    { reduced, flat } = prefs();
  useEffect(() => {
    if (reduced || flat) return;
    let done = false,
      frame = 0,
      dispose = () => {};
    import("three").then(async (T) => {
      const cv = canvas.current;
      if (!cv || !cv.getContext("webgl2")) return;
      const texture = await new T.TextureLoader().loadAsync("/threshold.png");
      if (done) {
        texture.dispose();
        return;
      }
      const gl = new T.WebGLRenderer({ canvas: cv, alpha: true });
      const scene = new T.Scene(),
        camera = new T.PerspectiveCamera(54, 1, 0.01, 100);
      camera.position.z = 5;
      const shader = new T.ShaderMaterial({
        uniforms: { photo: { value: texture }, t: { value: 0 } },
        vertexShader:
          "varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: `varying vec2 v;uniform sampler2D photo;uniform float t;
 void main(){vec2 p=v; float water=1.-smoothstep(.18,.26,p.y);
 p.y+=water*(.0016*sin(v.y*325.+t*1.5+sin(v.x*43.+t))+.001*sin(v.y*480.-t*2.));
 vec3 c=texture2D(photo,p).rgb;
 c+=vec3(.14,.09,.045)*exp(-length((v-vec2(.5,.32))*vec2(22.,10.)))*(.6+.4*sin(t*1.3));
 gl_FragColor=vec4(c,1.);}`,
      });
      const plane = new T.Mesh(new T.PlaneGeometry(1, 1), shader);
      scene.add(plane);
      const dust = new T.BufferGeometry();
      dust.setAttribute(
        "position",
        new T.Float32BufferAttribute(
          Array.from({ length: 1100 }, () => [
            (Math.random() - 0.5) * 11,
            (Math.random() - 0.5) * 7,
            Math.random() * 3 + 0.1,
          ]).flat(),
          3,
        ),
      );
      const stars = new T.Points(
        dust,
        new T.PointsMaterial({
          color: 0xe6dbff,
          size: 0.009,
          transparent: true,
          opacity: 0.63,
        }),
      );
      scene.add(stars);
      function resize() {
        const w = cv!.clientWidth,
          h = cv!.clientHeight;
        gl.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        plane.scale.set((5.22 * w) / h, 5.22, 1);
      }
      resize();
      let x = 0,
        y = 0;
      function move(e: PointerEvent) {
        x = e.clientX / innerWidth - 0.5;
        y = e.clientY / innerHeight - 0.5;
      }
      function draw(t: number) {
        shader.uniforms.t.value = t * 0.001;
        stars.rotation.z = 0.015 * Math.sin(t * 0.00015);
        stars.position.y = 0.07 * Math.sin(t * 0.0004);
        camera.position.x += (x * 0.09 - camera.position.x) * 0.03;
        camera.position.y += (-y * 0.06 - camera.position.y) * 0.03;
        gl.render(scene, camera);
        frame = requestAnimationFrame(draw);
      }
      addEventListener("resize", resize);
      addEventListener("pointermove", move);
      draw(0);
      dispose = () => {
        cancelAnimationFrame(frame);
        removeEventListener("resize", resize);
        removeEventListener("pointermove", move);
        dust.dispose();
        plane.geometry.dispose();
        shader.dispose();
        texture.dispose();
        stars.material.dispose();
        gl.dispose();
      };
    });
    return () => {
      done = true;
      dispose();
    };
  }, [reduced, flat]);
  return (
    <div className={"entrance " + (enter ? "entering" : "")} ref={stage}>
      <div className="landscape">
        <canvas ref={canvas} />
      </div>
      <div className="intro">
        <div className="eyebrow">
          <i />
          The Collective Dream Universe
          <i />
        </div>
        <h1>
          Have we met before...
          <br />
          <em>somewhere in a dream?</em>
        </h1>
        <p>
          Every night, billions of minds create worlds.
          <br />
          Discover where yours overlaps.
        </p>
        <div className="actions">
          <button
            className="primary"
            disabled={enter}
            onClick={() => {
              set(true);
              router.prefetch("/record");
              setTimeout(() => router.push("/record"), reduced ? 0 : 1350);
            }}
          >
            Enter the Dream <ArrowRight size={18} />
          </button>
          <Link className="button glass" href="/universe">
            <Compass size={18} /> Explore the Universe
          </Link>
        </div>
      </div>
      <Link className="about" href="/onboarding">
        How it works <MoveUpRight size={15} />
      </Link>
    </div>
  );
}
