import { useCallback, useEffect, useState } from 'react';
import { API_BASE_URL } from '../config/api';
import { Link } from 'react-router-dom';
export default function Admin() {
  const [data, set] = useState(),
    [page, turn] = useState(0),
    [error, warn] = useState('');
  const load = useCallback(
    async function fetchPage(path = '', disabled) {
      if (path && !confirm('Confirm this account or pickup change?')) return;
      try {
        warn('');
        const response = await fetch(API_BASE_URL + '/api/admin' + (path || '?page=' + page), {
          method: !path ? 'GET' : disabled === undefined ? 'PUT' : 'PATCH',
          headers: {
            Authorization: 'Bearer ' + localStorage.userToken,
            'Content-Type': 'application/json',
          },
          body: path ? JSON.stringify({ disabled }) : undefined,
        });
        if (!response.ok) throw Error((await response.json()).message);
        if (path) return fetchPage();
        set(await response.json());
      } catch (e) {
        warn(e.message || 'Unable to load records.');
      }
    },
    [page],
  );
  useEffect(() => {
    load();
  }, [load]);
  return (
    <main className="operations">
      <Link to="/user/dashboard">← Dashboard</Link>
      <h1>Operations</h1>
      <p role="alert">{error}</p>
      {data && (
        <>
          <section>
            {Object.entries(data.stats).map(([k, v]) => (
              <article key={k}>
                {k}
                <h2>{v}</h2>
              </article>
            ))}
          </section>
          {['users', 'partners', 'pickups'].map((k) => (
            <div key={k}>
              <h2>{k}</h2>
              {data[k].map((r) => (
                <article key={r._id}>
                  {r.name || r.scrapType} ·{' '}
                  {r.email || [r.address, r.preferredDate, r.status].join(' · ')}
                  {k === 'pickups' ? (
                    ['PENDING', 'ACCEPTED', 'ARRIVING', 'ARRIVED', 'PICKUP_IN_PROGRESS'].includes(
                      r.status.toUpperCase(),
                    ) && (
                      <button onClick={() => load('/pickups/' + r._id + '/cancel')}>Cancel</button>
                    )
                  ) : (
                    <button
                      onClick={() =>
                        load('/' + (k === 'users' ? 'user' : 'rider') + '/' + r._id, !r.disabled)
                      }
                    >
                      {r.disabled ? 'Enable' : 'Suspend'}
                    </button>
                  )}
                </article>
              ))}
            </div>
          ))}
          <button disabled={!page} onClick={() => turn(page - 1)}>
            Previous
          </button>{' '}
          Page {page + 1}{' '}
          <button
            disabled={(page + 1) * 25 >= Math.max(...Object.values(data.stats))}
            onClick={() => turn(page + 1)}
          >
            Next
          </button>
        </>
      )}
    </main>
  );
}
