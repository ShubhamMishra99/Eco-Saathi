import { Link } from 'react-router-dom';
export default function Input() {
  return (
    <main className="arrival">
      <header>
        <strong>EcoSaathi</strong>
        <Link to="/rider/login">Ride with us ↗</Link>
      </header>
      <section>
        <div>
          <small>DOORSTEP RECYCLING</small>
          <h1>
            Less clutter.
            <br />
            <em>More value.</em>
          </h1>
          <p>
            Turn paper, plastic, metal and more into wallet credit. Choose a pickup slot and follow
            your collection from doorstep to recycling centre.
          </p>
          <Link className="go" to="/user/login">
            Book a pickup →
          </Link>
        </div>
        <svg
          viewBox="0 0 520 440"
          role="img"
          aria-label="EcoSaathi electric collection truck on a leafy street"
        >
          <rect width="520" height="440" rx="36" fill="#d8efe1" />
          <circle cx="385" cy="105" r="58" fill="#ffdb78" />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i} transform={'translate(' + i * 106 + ' ' + (150 - (i % 3) * 32) + ')'}>
              <path fill="#bfdfcc" d="M0 185V0H96V185" />
              {[18, 48, 78].map((y) => (
                <path
                  key={y}
                  stroke="#edf7e7"
                  strokeWidth="14"
                  strokeDasharray="13 12"
                  d={'M13 ' + y + 'h71'}
                />
              ))}
            </g>
          ))}
          <path
            fill="#8fc39e"
            d="M0 312Q130 255 340 310T520 276V404Q520 440 484 440H36Q0 440 0 404Z"
          />
          {[60, 454].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="193" rx="47" ry="103" fill="#39855d" />
              <path
                stroke="#124837"
                strokeWidth="6"
                fill="none"
                d={'M' + x + ' 330v-165m0 70l-26 -35m26 64l28 -45'}
              />
            </g>
          ))}
          <ellipse cx="259" cy="363" rx="211" ry="17" fill="#40775b" />
          <rect x="80" y="150" width="228" height="170" rx="14" fill="#064734" />
          <path fill="#acdf56" d="M318 195H394L443 267V334H318Z" />
          <path fill="#164639" d="M333 210H385L421 265H333Z" />
          <path stroke="#f9f9df" strokeWidth="12" d="M423 289h20" />
          <path stroke="#11382e" strokeWidth="19" d="M75 329H448" />
          {[146, 378].map((x) => (
            <g key={x}>
              <circle cx={x} cy="332" r="37" fill="#152f28" />
              <circle cx={x} cy="332" r="18" fill="#ebf3de" />
              <circle cx={x} cy="332" r="8" fill="#648473" />
            </g>
          ))}
          <path fill="#acdf56" d="M168 231Q158 192 225 183Q225 235 182 231L207 202Z" />
          <text x="194" y="270" textAnchor="middle" fontSize="30" fontWeight="700" fill="white">
            EcoSaathi
          </text>
        </svg>
      </section>
      <footer>
        {[
          ['01', 'Choose your materials', 'Tell us what to collect and how much.'],
          ['02', 'Set a time', 'Save an address and choose a slot.'],
          ['03', 'Track your pickup', 'See rider updates and your final credit.'],
        ].map(([n, title, copy]) => (
          <article key={n}>
            <small>{n}</small>
            <h2>{title}</h2>
            {copy}
          </article>
        ))}
      </footer>
    </main>
  );
}
