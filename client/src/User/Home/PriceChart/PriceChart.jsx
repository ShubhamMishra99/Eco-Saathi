import { useState, useEffect } from 'react';
import { API_BASE_URL } from '../../../config/api';
export default function PriceChart() {
  const [rates, setRates] = useState(),
    [filter, set] = useState('');
  useEffect(() => {
    fetch(API_BASE_URL + '/api/rates')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setRates)
      .catch(() => setRates(null));
  }, []);
  return (
    <section className="ledger">
      <h2>Recycling rates</h2>
      <p>Wallet credit is calculated using the final weight recorded by your rider.</p>
      {!rates ? (
        <p role="status">
          {rates === null ? 'Rates unavailable. Reopen this tab to retry.' : 'Loading rates…'}
        </p>
      ) : (
        <>
          <label>
            Material{' '}
            <select value={filter} onChange={(e) => set(e.target.value)}>
              <option value="">All materials</option>
              {Object.keys(rates).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {Object.entries(rates)
            .filter(([k]) => !filter || filter === k)
            .map(([k, v]) => (
              <article key={k}>
                <strong>{k}</strong>
                <span>₹{v} / kg</span>
              </article>
            ))}
        </>
      )}
    </section>
  );
}
