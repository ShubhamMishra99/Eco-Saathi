import { useUserSocket } from '../../../components/context/UserSocketContext';
export default function Rewards() {
  const { statistics, pickups } = useUserSocket();
  const completed = pickups.filter((p) => p.status.toUpperCase() === 'COMPLETED');
  return (
    <section className="ledger">
      <h2>Rewards</h2>
      <p>Earn 10 points per kilogram, plus 50 bonus points for every full 10 kg in a pickup.</p>
      <article>
        <strong>{statistics.rewardPoints} points</strong>
        <span>Wallet credit · ₹{statistics.walletBalance}</span>
      </article>
      <h3>Completed pickups</h3>
      {!completed.length && <p>Your first credit will appear after a rider completes a pickup.</p>}
      {completed.map((p) => (
        <article key={p._id}>
          <strong>
            {p.scrapType} · {p.actualWeight} kg
          </strong>
          <span>
            {p.preferredDate} · +{p.rewardPoints} pts · ₹{p.amount}
          </span>
        </article>
      ))}
    </section>
  );
}
