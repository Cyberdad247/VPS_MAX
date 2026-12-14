import { useEffect, useRef, useState, type CSSProperties } from "react";
import worldTreeImage from "./assets/world-tree-control-center.jpg";

const throneImage = "https://i.postimg.cc/Lssx07X3/1787629062694-01a036fd-ed60-74c1-b1c7-5e5177f9ba69.png";

type Realm = {
  id: string;
  index: string;
  name: string;
  system: string;
  summary: string;
  color: string;
  image: string;
  position?: string;
  nodes: string[];
};

const realms: Realm[] = [
  {
    id: "throne",
    index: "I",
    name: "The Throne Room",
    system: "HERMES DASHBOARD",
    summary: "The sovereign command chamber. Convene agents, inspect missions, and coordinate every service from one operational council.",
    color: "#f2bd62",
    image: throneImage,
    nodes: ["Council", "Missions", "Agents", "Telemetry"],
  },
  {
    id: "brains",
    index: "II",
    name: "The Twin Brains",
    system: "OPEN-NOTEBOOK + GEMINI NOTEBOOKLM",
    summary: "Local reasoning and cloud synthesis share one cognitive bus. Move from private research to grounded multimodal intelligence without breaking context.",
    color: "#50e6ff",
    image: worldTreeImage,
    position: "center 34%",
    nodes: ["Open Notebook", "NotebookLM", "Context Sync", "Research"],
  },
  {
    id: "mempalace",
    index: "III",
    name: "Mempalace",
    system: "VFS ICM FILE STORAGE",
    summary: "A navigable memory substrate for files, embeddings, agent artifacts, and reflected context. Every root resolves to a real path.",
    color: "#42f0c1",
    image: worldTreeImage,
    position: "center 74%",
    nodes: ["/vfs/mempalace", "ICM Index", "Refractions", "File Explorer"],
  },
  {
    id: "bifrost",
    index: "IV",
    name: "The Bifrost Bridge",
    system: "OMNI-ROUTER FABRIC",
    summary: "Intent enters once and exits through the best path. Ouroboros governs Omni-router, 9Router, BitRouter, and Atlas inference as one resilient gateway.",
    color: "#ba83ff",
    image: worldTreeImage,
    position: "center 58%",
    nodes: ["Omni-router", "9Router", "BitRouter", "Atlas Inference"],
  },
];

const routes = [
  ["HERMES", "hermes://dashboard", "8 ms", "active"],
  ["OPEN NOTEBOOK", "brain://local/reason", "12 ms", "active"],
  ["NOTEBOOKLM", "brain://gemini/ground", "31 ms", "active"],
  ["MEMPALACE", "vfs://mempalace/root", "4 ms", "active"],
  ["ATLAS", "infer://atlas/select", "18 ms", "standby"],
];

function Sigil() {
  return <svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="35" /><path d="M40 66V32m0 9L22 24m18 8 15-18M39 51 18 39m23 8 22-25M19 63h42" /><circle cx="40" cy="13" r="3" /><circle cx="20" cy="23" r="3" /><circle cx="16" cy="39" r="3" /><circle cx="57" cy="15" r="3" /><circle cx="64" cy="22" r="3" /></svg>;
}

function TopNav({ active }: { active: string }) {
  return <header className="top-nav"><a className="wordmark" href="#summit" aria-label="Camelot VPS Hub home"><Sigil /><span><strong>CAMELOT-VPS</strong><small>SOVEREIGN SYSTEMS HUB</small></span></a><nav>{realms.map((realm) => <a className={active === realm.id ? "active" : ""} href={`#${realm.id}`} key={realm.id}>{realm.index}. {realm.name.replace("The ", "")}</a>)}</nav><div className="nav-status"><i /> ALL REALMS ONLINE</div></header>;
}

function RealmSection({ realm, onLaunch }: { realm: Realm; onLaunch: (realm: Realm, node?: string) => void }) {
  return <section id={realm.id} className={`realm realm-${realm.id}`} style={{ "--realm": realm.color } as CSSProperties}>
    <div className="realm-image"><img src={realm.image} style={{ objectPosition: realm.position }} onError={(e) => { e.currentTarget.src = worldTreeImage; }} alt="" /><div className="realm-shade" /></div>
    <div className="realm-grid">
      <div className="realm-copy reveal"><p className="chapter">REALM {realm.index} / CAMELOT-VPS</p><h2>{realm.name}</h2><h3>{realm.system}</h3><p className="realm-summary">{realm.summary}</p><div className="realm-actions"><button className="primary-action" onClick={() => onLaunch(realm)}>ENTER INTERFACE <span>-&gt;</span></button><a href="#nexus">VIEW NEXUS MAP</a></div></div>
      <div className="module-console reveal">
        <div className="console-head"><span>INTEGRATED ENDPOINTS</span><b>SYNCED</b></div>
        {realm.nodes.map((node, i) => <button key={node} onClick={() => onLaunch(realm, node)}><span className="node-number">0{i + 1}</span><span><strong>{node}</strong><small>{realm.id}://{node.toLowerCase().replace(/ /g, "-")}</small></span><i>OPEN</i></button>)}
        <div className="console-foot"><span>CONTEXT PRESERVED</span><span>AUTH: HEIMDALL</span><span>LATENCY: {realm.id === "mempalace" ? "4" : "12"} MS</span></div>
      </div>
    </div>
    <a href={realm.id === "bifrost" ? "#nexus" : `#${realms[realms.findIndex((item) => item.id === realm.id) + 1]?.id}`} className="scroll-cue"><span>CONTINUE DESCENT</span><i /></a>
  </section>;
}

function LaunchDrawer({ realm, node, onClose }: { realm: Realm | null; node: string; onClose: () => void }) {
  if (!realm) return null;
  return <div className="drawer-backdrop" onClick={onClose}><aside className="launch-drawer" style={{ "--realm": realm.color } as CSSProperties} onClick={(e) => e.stopPropagation()}><button className="drawer-close" onClick={onClose}>CLOSE X</button><p className="chapter">SECURE HANDOFF / {realm.index}</p><h2>{node || realm.system}</h2><p>Opening a sovereign session inside the Camelot-VPS shared context envelope.</p><div className="handoff"><div><span>IDENTITY</span><b>VERIFIED</b></div><div><span>CONTEXT</span><b>HYDRATED</b></div><div><span>ROUTE</span><b>ENCRYPTED</b></div></div><div className="terminal"><p>&gt; heimdall.verify(identity)</p><p>&gt; mempalace.mount(context)</p><p>&gt; bifrost.route("{realm.id}")</p><p className="terminal-ok">SESSION READY_</p></div><button className="primary-action" onClick={onClose}>LAUNCH {node || realm.name.toUpperCase()} <span>-&gt;</span></button><small className="drawer-note">Connect this action to the deployed repository URL in the realm manifest.</small></aside></div>;
}

export default function App() {
  const [active, setActive] = useState("throne");
  const [drawer, setDrawer] = useState<{ realm: Realm | null; node: string }>({ realm: null, node: "" });
  const [selectedRoute, setSelectedRoute] = useState(0);
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sections = document.querySelectorAll<HTMLElement>(".realm");
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) setActive(entry.target.id); }), { threshold: .48 });
    sections.forEach((section) => observer.observe(section));
    const move = (event: MouseEvent) => { if (cursorRef.current) cursorRef.current.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`; };
    window.addEventListener("mousemove", move);
    return () => { observer.disconnect(); window.removeEventListener("mousemove", move); };
  }, []);

  const launch = (realm: Realm, node = "") => setDrawer({ realm, node });

  return <main className="hub-shell"><div ref={cursorRef} className="cursor-glow" /><TopNav active={active} />
    <section id="summit" className="summit"><div className="summit-image"><img src={throneImage} onError={(e) => { e.currentTarget.src = worldTreeImage; }} alt="Camelot sovereign systems command center" /></div><div className="summit-vignette" /><div className="summit-copy"><p className="chapter">THE SOVEREIGN OPERATING PLANE</p><h1>Camelot-VPS<br /><span>Worlds, united.</span></h1><p>One cinematic interface for command, cognition, memory, routing, and inference. Every realm is an operating system. Every passage carries context.</p><a className="primary-action" href="#throne">ENTER THE HUB <span>DOWN</span></a></div><div className="summit-rail">{realms.map((realm) => <a href={`#${realm.id}`} key={realm.id}><b>{realm.index}</b><span>{realm.name}<small>{realm.system}</small></span></a>)}</div></section>
    {realms.map((realm) => <RealmSection realm={realm} key={realm.id} onLaunch={launch} />)}
    <section id="nexus" className="nexus"><div className="nexus-copy reveal"><p className="chapter">UNIFIED CONTROL PLANE</p><h2>The Nexus</h2><p>Observe the entire Camelot fabric, choose a destination, and preserve one identity and memory state across every repository.</p></div><div className="nexus-layout"><div className="route-table reveal"><div className="console-head"><span>LIVE SERVICE ROUTES</span><b>5 CONNECTED</b></div>{routes.map((route, i) => <button className={selectedRoute === i ? "selected" : ""} onClick={() => setSelectedRoute(i)} key={route[0]}><i /><strong>{route[0]}</strong><span>{route[1]}</span><small>{route[2]}</small></button>)}</div><div className="route-visual reveal"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="nexus-core"><Sigil /><strong>{routes[selectedRoute][0]}</strong><span>{routes[selectedRoute][3].toUpperCase()}</span></div>{realms.map((realm, i) => <a href={`#${realm.id}`} className={`satellite sat-${i}`} key={realm.id}>{realm.index}</a>)}</div><div className="nexus-command reveal"><p>ROUTE DIRECTIVE</p><h3>{routes[selectedRoute][0]}</h3><code>{routes[selectedRoute][1]}</code><dl><div><dt>TRUST</dt><dd>VERIFIED</dd></div><div><dt>LATENCY</dt><dd>{routes[selectedRoute][2]}</dd></div><div><dt>CONTEXT</dt><dd>SHARED</dd></div></dl><button className="primary-action" onClick={() => launch(realms[Math.min(selectedRoute, realms.length - 1)], routes[selectedRoute][0])}>OPEN CHANNEL <span>-&gt;</span></button></div></div></section>
    <footer><div className="wordmark"><Sigil /><span><strong>CAMELOT-VPS</strong><small>MEMCASTLE CONTROL CONSOLE</small></span></div><p>HUMANITY X AI X HIGHER GROUND</p><a href="#summit">RETURN TO SUMMIT</a></footer>
    <LaunchDrawer realm={drawer.realm} node={drawer.node} onClose={() => setDrawer({ realm: null, node: "" })} />
  </main>;
}