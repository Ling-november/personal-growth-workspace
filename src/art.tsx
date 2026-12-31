// Original landscape made of contour layers. Seeded geometry stays still on re-render.
import { memo } from 'react'
export const Ridge = memo(function Ridge() {
  let seed = 135
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const ridge = (points: number[][], noise: number) => {
    let path = 'M' + points[0].join(' ')
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [x, y] = points[i]
      for (let n = a + 3; n < x; n += 3)
        path += 'L' + n + ' ' + (b + ((n - a) / (x - a)) * (y - b) + (rand() - 0.5) * noise).toFixed(1)
      path += 'L' + x + ' ' + y
    }
    return path + 'V230H0Z'
  }
  return (
    <svg className="ridge" viewBox="0 0 800 220" preserveAspectRatio="xMaxYMax slice" aria-hidden>
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#cfe5ff" />
          <stop offset=".67" stopColor="#f2f8ff" />
        </linearGradient>
        <linearGradient id="rock" x2="0.3" y2="1">
          <stop stopColor="#6599de" />
          <stop offset="1" stopColor="#bddaff" />
        </linearGradient>
        <linearGradient id="haze">
          <stop stopColor="#eff6ff" />
          <stop offset=".46" stopColor="#eff6ff" stopOpacity=".1" />
          <stop offset="1" stopColor="#eff6ff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="pine" x2="1" y2="0">
          <stop stopColor="#6eabef" />
          <stop offset="1" stopColor="#245597" />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H800V220H0z" />
      <circle cx="470" cy="78" r="40" fill="#fff" opacity=".85" />
      <path
        fill="#fff"
        opacity=".63"
        d="M250 85q28-15 67-12 25-27 72-7 36 1 50 6l-53-1-41 9zm381-22q39-5 54-16 21-6 44 1l71-13v7l-65 10-55 3z"
      />
      <path
        fill="#c2defc"
        d={ridge(
          [
            [0, 135],
            [180, 90],
            [210, 110],
            [308, 64],
            [325, 74],
            [353, 67],
            [399, 95],
            [425, 77],
            [499, 114],
            [600, 75],
            [674, 86],
            [724, 52],
            [800, 85],
          ],
          6,
        )}
      />
      <path
        fill="#a7cbf5"
        d={ridge(
          [
            [0, 145],
            [248, 130],
            [311, 101],
            [349, 117],
            [400, 89],
            [460, 115],
            [485, 90],
            [520, 94],
            [547, 105],
            [720, 80],
            [800, 35],
          ],
          5,
        )}
      />
      <path
        fill="url(#rock)"
        d={ridge(
          [
            [170, 183],
            [377, 137],
            [445, 131],
            [522, 86],
            [542, 88],
            [570, 59],
            [587, 52],
            [603, 33],
            [624, 61],
            [640, 65],
            [684, 110],
            [720, 120],
            [800, 100],
          ],
          5,
        )}
      />
      <path
        fill="#f9fcff"
        d="m443 131 79-46 18 2 30-29 16-7 17-19-9 26-13 10 5 2-34 28 7-14-28 21 8-12-27 10 11-11z"
      />
      <path
        fill="#d7eaff"
        d="m603 32 22 28 16 4 44 46-41-29-14-2-16-18 4 13-14-16-20 35-32 17 25-24 21-30z"
      />
      <path
        fill="#4e82c8"
        opacity=".63"
        d="m604 38 14 34-11-14-14 24 5-15-37 46 45-35-11 18 21-16 26 30-24-36 28 17-26-31z"
      />
      <path
        fill="#88b5ea"
        d={ridge(
          [
            [35, 140],
            [200, 113],
            [281, 132],
            [324, 117],
            [403, 160],
            [455, 150],
            [500, 137],
            [562, 130],
            [670, 102],
            [740, 75],
            [800, 85],
          ],
          4,
        )}
      />
      <path
        fill="#b6d7f9"
        d={ridge(
          [
            [0, 166],
            [210, 133],
            [350, 143],
            [429, 159],
            [509, 140],
            [590, 154],
            [683, 135],
            [800, 91],
          ],
          3,
        )}
      />
      <path
        fill="#79aae6"
        d={ridge(
          [
            [130, 148],
            [254, 152],
            [383, 176],
            [450, 167],
            [537, 173],
            [596, 143],
            [633, 139],
            [699, 114],
            [744, 118],
            [800, 79],
          ],
          4,
        )}
      />
      <path
        fill="#588ed1"
        d={ridge(
          [
            [200, 196],
            [310, 170],
            [450, 189],
            [541, 163],
            [629, 166],
            [700, 132],
            [800, 120],
          ],
          3,
        )}
      />
      <path fill="#c9e2fc" d="m265 177 307 4-39 5 84 4-90 3 38 15-293 12z" />
      <path fill="#8cb8ec" d="m373 185 120-1-65 3zm85 12 119-3-27 9z" />
      <path
        fill="url(#pine)"
        d={ridge(
          [
            [80, 162],
            [224, 152],
            [315, 175],
            [410, 200],
            [510, 220],
            [591, 187],
            [661, 180],
            [800, 124],
          ],
          3,
        )}
      />
      {Array.from({ length: 200 }, (_, i) => {
        const x = i < 90 ? 175 + rand() * 244 : 520 + rand() * 284
        const y = x < 500 ? 148 + (x - 175) * 0.25 : 227 - (x - 520) * 0.345
        const h = (rand() * 0.85 + 0.15) * (x < 500 ? 21 : 12 + (x - 520) * 0.19)
        return (
          <path
            key={i}
            transform={'translate(' + x + ' ' + (y + rand() * 12) + ') scale(' + h / 40 + ')'}
            fill={x < 500 ? '#71a4dd' : x < 670 ? '#437bbd' : '#265996'}
            d="M0 -40 5 -26 2 -27 8 -15 4 -17 10 -5 5 -7 12 3H-12L-5 -8 -10 -6 -4 -18 -8 -16 -2 -27 -5 -26Z"
          />
        )
      })}
      <path
        fill="#204f91"
        d={ridge(
          [
            [485, 225],
            [577, 210],
            [692, 170],
            [751, 159],
            [800, 134],
          ],
          4,
        )}
      />
      <g fill="none" stroke="#5685bb" strokeWidth="1.7" strokeLinecap="round">
        <path d="M360 39q5 0 9 5 3-6 10-7m6 18q5-1 7 3 3-4 8-4m2-23q4 0 6 3 4-5 10-5" />
      </g>
      <path fill="url(#haze)" d="M0 0H800V220H0z" />
    </svg>
  )
})
export function EmptyArt({ folder = false }: { folder?: boolean }) {
  return (
    <svg width="100" height="65" viewBox="0 0 110 74" aria-hidden>
      <ellipse cx="54" cy="65" rx="42" ry="4" fill="#edf3fd" />
      <path fill="#eef5ff" d="M18 60Q4 37 34 22T83 28Q106 48 86 61Z" />
      <g stroke="#9fbff4" fill="none" strokeWidth="1.7" strokeLinecap="round">
        <path d="M15 26h6m-3-3v6m67-12h6m-3-3v6M8 50h4" />
        <circle cx="98" cy="42" r="1.6" />
      </g>
      {folder ? (
        <>
          <path fill="#a4c7fa" d="M27 21h17l6 6h31v33H27Z" />
          <path fill="white" d="M33 31H77V55H33Z" />
          <path fill="#d8e9ff" stroke="#85aef0" d="M27 61 33 36H87L80 61Z" />
        </>
      ) : (
        <>
          <g transform="rotate(-9 50 35)">
            <rect x="33" y="12" width="41" height="50" rx="5" fill="#c4dbff" stroke="#8eb2ed" />
            <rect x="37" y="16" width="33" height="42" rx="3" fill="#fff" />
            <rect x="45" y="9" width="18" height="8" rx="3" fill="#7ba5ed" />
            <path
              stroke="#b7cfee"
              strokeWidth="3"
              strokeLinecap="round"
              d="M44 27h18m-18 8h15m-15 8h9"
            />
          </g>
          <circle cx="73" cy="52" r="13" fill="#5086e9" stroke="#fff" strokeWidth="2" />
          <path fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" d="m67 52 4 4 8-9" />
        </>
      )}
    </svg>
  )
}
