import { Link } from 'react-router-dom';
export default function Footer() {
  return (
    <footer className="eco-end">
      <Link to="/">EcoSaathi · Home</Link>
      <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>Back to top ↑</button>
    </footer>
  );
}
