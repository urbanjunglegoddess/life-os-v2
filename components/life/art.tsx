import type { Hub } from "@/lib/life";

export function Mark() {
  return (
    <svg
      width="38"
      height="38"
      aria-hidden
      viewBox="-22 -22 44 44"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    >
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          transform={"rotate(" + 45 * i + ")"}
          d="M0 -3Q-8 -11 0 -20Q8 -11 0 -3Z"
        />
      ))}
      <circle r="3" fill="currentColor" />
    </svg>
  );
}

function Frond({ transform }: { transform: string }) {
  return (
    <g transform={transform} strokeLinejoin="round">
      <path d="M0 0 Q12 -75 0 -153" strokeWidth="2" fill="none" />
      {Array.from({ length: 8 }, (_, i) =>
        [-1, 1].map((side) => {
          const y = -18 - i * 16,
            x = 6 * (1 - Math.pow(1 + (2 * y) / 153, 2));
          return (
            <path
              key={side + ":" + i}
              transform={
                "translate(" +
                x +
                " " +
                y +
                ") scale(" +
                side * (1 - i * 0.088) +
                " " +
                (1 - i * 0.055) +
                ")"
              }
              d="M0 0 Q22 -43 72 -45 Q56 -40 41 -24 Q24 -6 0 0Z"
            />
          );
        }),
      )}
    </g>
  );
}

export function Horizon() {
  return (
    <svg
      className="horizon"
      aria-hidden
      viewBox="0 0 320 300"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <linearGradient id="haze" x2="0" y2="1">
          <stop stopColor="#581a81" />
          <stop offset=".63" stopColor="#c35e86" />
          <stop offset="1" stopColor="#401065" />
        </linearGradient>
        <linearGradient id="disc" x2="0" y2="1">
          <stop stopColor="#ffe692" />
          <stop offset="1" stopColor="#f38a32" />
        </linearGradient>
      </defs>
      <path fill="url(#haze)" d="M0 0H320V300H0Z" />
      <g fill="none" stroke="#ffcf75" opacity=".56" strokeWidth=".8">
        {[59, 65, 91, 128].map((r) => (
          <circle key={r} cx="182" cy="133" r={r} />
        ))}
        <path d="M182 0V74M116 133H320M90 41L142 93M222 93L274 41" />
      </g>
      <circle fill="url(#disc)" cx="182" cy="133" r="51" />
      <g fill="#ffe4a4">
        {[
          [182, 42, 6],
          [94, 74, 4],
          [125, 26, 2],
          [235, 84, 3],
          [261, 20, 2],
          [62, 126, 4],
          [293, 83, 5],
        ].map(([x, y, r]) => (
          <path
            key={x}
            transform={"translate(" + x + " " + y + ") scale(" + r + ")"}
            d="M0 -1.6Q0 0 1 0Q0 0 0 1.6Q0 0 -1 0Q0 0 0 -1.6"
          />
        ))}
      </g>
      <path
        fill="#88467f"
        d="M0 165L71 111L145 166L192 144L213 153L257 112L320 156V300H0Z"
      />
      <path
        fill="#552763"
        d="M0 126Q63 127 141 175Q177 153 224 182L320 122V300H0Z"
      />
      <path fill="#36174e" d="M0 153Q145 242 241 168Q292 148 320 150V300H0Z" />
      <g fill="none" stroke="#e6a457" strokeWidth=".8" opacity=".72">
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            transform={"translate(0 " + i * 6 + ")"}
            d="M40 181C194 257 197 157 337 152"
          />
        ))}
      </g>
      <g fill="#241337" stroke="#241337">
        <Frond transform="translate(298 321) rotate(-27) scale(1.3)" />
        <Frond transform="translate(320 205) rotate(9) scale(1.1)" />
      </g>
      <g fill="#130f26" stroke="#130f26">
        <Frond transform="translate(271 333) rotate(-56) scale(1.24)" />
        <Frond transform="translate(332 328) rotate(-8) scale(1.05)" />
      </g>
      <g fill="none" stroke="#e8ab59" strokeWidth=".7">
        <Frond transform="translate(325 315) rotate(-33) scale(.88)" />
      </g>
    </svg>
  );
}

export function Motif({ hub }: { hub: Hub }) {
  return (
    <svg
      aria-hidden
      className="motif"
      viewBox="0 0 112 110"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.15"
    >
      {hub === "Lifestyle" ? (
        <Frond transform="translate(54 123) rotate(28) scale(.59)" />
      ) : (
        Array.from({ length: 10 }, (_, i) =>
          hub === "Productivity" ? (
            <path
              key={i}
              d="M2 111L66 23L128 111"
              transform={"translate(0 " + i * 7 + ")"}
            />
          ) : hub === "Academic" ? (
            <path
              key={i}
              d="M28 121V64A39 39 0 0 1 106 64V121"
              transform={"translate(" + i * 5 + " " + i * 4 + ")"}
            />
          ) : (
            <circle key={i} cx={100 + i * 2} cy="104" r={74 - i * 4} />
          ),
        )
      )}
    </svg>
  );
}
