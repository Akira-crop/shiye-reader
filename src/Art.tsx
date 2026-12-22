function ridge(y: number, seed: number, shift: number) {
  let s = seed
  const rnd = () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
  let path = 'M0 145'
  for (let x = 0; x <= 420; x += 1) {
    const k = x + shift
    const h =
      Math.sin(k * 0.033) + Math.sin(k * 0.08) * 0.3 + Math.sin(k * 0.18) * 0.1 + Math.sin(k * 0.43) * 0.06
    path += 'L' + x + ',' + (y + (240 - x) * 0.13 + h * (5 + x / 34) + rnd() * 2).toFixed(1)
  }
  return path + 'V145Z'
}
const layers = [ridge(83, 22, 21), ridge(94, 76, 91), ridge(111, 63, 172), ridge(126, 19, 245)]
export function Mountains() {
  return (
    <svg className="mountains" viewBox="0 0 420 145" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="mist" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#7c8273" />
          <stop offset="1" stopColor="#ede3cd" />
        </linearGradient>
        <linearGradient id="blend">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".5" stopColor="white" />
        </linearGradient>
        <mask id="fade">
          <rect width="420" height="145" fill="url(#blend)" />
        </mask>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency=".65" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <clipPath id="land">
          <path d={layers[0]} />
        </clipPath>
        <g id="pine" fill="#717763">
          <path d="M0 0l-1-26L0-40l1 23L.5 0z" />
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              d="M0 0L-7 7l3-1-6 4 8-2 2-2 2 1 6 1-5-4 3 1Z"
              transform={'translate(0 ' + (-40 + i * 3.6) + ') scale(' + (0.23 + i * 0.11) + ')'}
            />
          ))}
        </g>
      </defs>
      <g mask="url(#fade)">
        <circle cx="271" cy="51" r="23" fill="#ec9969" opacity=".76" />
        <path d="M199 64h98m-47-4h80m-41 5h31" stroke="#fff8e7" strokeWidth="1.4" opacity=".65" />
        {layers.map((d, i) => (
          <path key={i} d={d} fill="url(#mist)" opacity={0.24 + i * 0.18} />
        ))}
        <path
          d="M167 127q68-7 113-1t87-1m-229 5q72-1 143 3"
          fill="none"
          stroke="#fff"
          strokeWidth="3"
          opacity=".45"
        />
        <g opacity=".64">
          {Array.from({ length: 58 }, (_, i) => {
            const x = 304 + i * 2.1
            return (
              <use
                key={i}
                href="#pine"
                transform={
                  'translate(' +
                  x +
                  ' ' +
                  (151 - i * 0.4 - Math.sin(i * 0.16) * 5) +
                  ') scale(' +
                  (0.13 + i * 0.009 + Math.sin(i * 25.5) * 0.14) +
                  ')'
                }
              />
            )
          })}
        </g>
        <g clipPath="url(#land)" opacity=".18">
          <rect width="420" height="145" filter="url(#grain)" />
        </g>
        <g fill="none" stroke="#786b58" strokeWidth="1.4" strokeLinecap="round">
          <path d="M182 49q6-.4 9 4 2-6 7-7m7-10q5 0 7 3 2-4 6-5m-52 27q4-1 6 2 1-3 5-4" />
        </g>
      </g>
    </svg>
  )
}
export function Cat() {
  return (
    <svg
      className="cat"
      viewBox="0 0 220 154"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <ellipse cx="111" cy="137" rx="86" ry="6" fill="#dfc9aa" opacity=".33" />
      <g stroke="#969779" strokeWidth="1.6">
        <path d="M169 115Q182 95 186 62M175 102Q186 90 198 88M46 123q-17-18-21-40" />
        <g fill="#a1a385">
          <path d="M185 73q-8-16 5-25 6 15-5 25ZM182 84q-13-5-12-18 12 3 12 18ZM180 95q4-18 24-18-7 15-24 18ZM184 92q15-2 19 6-9 5-19-6ZM28 97Q16 94 17 84q10 1 11 13Zm6 12q-15-2-18-12 14 1 18 12ZM31 102Q26 88 36 85q5 11-5 17Z" />
        </g>
      </g>
      <g stroke="#80583c" strokeWidth="1.9">
        <path fill="#ce8050" d="M51 115l118 2q10 2 9 11t-14 9l-117-2q-6-1-6-4z" />
        <path fill="#fff4d9" d="M52 117l108 2q-5 6-1 15l-115-2q-3-7 2-14Z" />
        <path stroke="#d9bf98" strokeWidth="1.2" d="M46 125l72 1m-41 3 77 1" />
        <path fill="#a0a286" d="M45 98l119-2 2 3-1 16 2 3-121 2q-9 0-9-12 0-9 8-10Z" />
        <path fill="#fff5df" d="M52 101l112-2q-4 8 1 16l-113 2q-8-7 0-16Z" />
        <path stroke="#d6bd9e" strokeWidth="1.2" d="M60 107l78-2m-29 6 48-1" />
        <path fill="#d87343" d="M74 109l14-1-1 19-7-6-7 6Z" />
        <path fill="#e89b58" d="M88 73Q117 26 152 54q19 13 15 33l-5 9-76 1Z" />
        <path stroke="#bb6d39" strokeWidth="5" d="M130 49q4 3 4 9m7-6q3 4 2 9m8-4 1 6" />
        <path fill="#fff3d9" d="M73 88q25-22 49 0l15 10H62Z" />
        <path
          fill="#efa65e"
          d="M52 65Q49 41 53 39q4-3 20 11 14-4 24 0 13-13 18-12 4 1 2 26 10 11 2 23-7 10-33 10-36 1-40-15-2-9 6-17Z"
        />
        <path fill="#e88b73" strokeWidth="1.2" d="M57 58l-1-11 10 7Zm47-5 9-8-1 12Z" />
        <path
          fill="#fff6e6"
          stroke="none"
          d="M48 79Q62 67 71 73q8 2 12-8 7 11 13 9 15-4 24 6-3 15-34 15-37 1-38-16Z"
        />
        <path stroke="#c57338" strokeWidth="4.4" d="m75 52 2 6m7-7v9m9-8-2 6M50 70l5 1m60-2-5 2" />
        <path d="M62 75q5 5 10-1m21 0q6 6 11 0M77 82q3 4 6-1 3 5 6 1" />
        <path d="M81 79h4l-2 2Z" fill="#815039" />
        <path stroke="#ebad88" strokeWidth="3" d="M60 81h5m36 0h5" />
        <path strokeWidth="1.2" d="m52 79-14-2m14 6-12 3m73-7 12-3m-11 7 11 3" />
        <path
          fill="#fff1d8"
          d="M72 94q-8-10-16-4-7 5-3 11 7 6 18 1 4-3 1-8Zm41 0q-6-8-15-4-7 5-4 11 6 6 18 1 5-3 1-8Z"
        />
        <path strokeWidth="1.3" d="m59 99 1 4m4-4 1 4m36-4 1 4m4-4 1 4" />
        <path fill="#ed9c59" d="M158 76q18 11 1 24-16 12-34 1-11-8-4-14 3-3 12 1 12 5 17-2" />
        <path stroke="#bf7138" strokeWidth="4" d="m140 91-3 6m13-8-2 9m10-11-1 5" />
      </g>
      <g stroke="#ad7241" strokeWidth="2">
        <path d="M125 32h7l-6 7h8m5-21 10-1-8 11 11-1" />
      </g>
      <path
        fill="#dda054"
        d="m35 50 2 7 6 2-6 2-2 7-2-7-6-2 6-2Zm63-38 2 5 5 2-5 1-2 6-1-6-6-1 6-2Zm75 19 2 5 5 1-5 2-2 5-1-5-5-2 5-1Z"
      />
    </svg>
  )
}
