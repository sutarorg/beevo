import Link from "next/link";
export default function NotFound() {
  return (<section className="hero"><div className="wrap" style={{ padding: "80px 0" }}><h1 className="h-xl">Page not found</h1><p className="lead">The page you asked for does not exist.</p><div className="hero-ctas"><Link className="btn btn-lime" href="/">Back to home</Link></div></div></section>);
}
