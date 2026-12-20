import React from 'react';

/**
 * Full-bleed vector twilight mountain, sunset peach horizon, golden pine forest,
 * and calm lake reflection backdrop inspired by a crisp dusk landscape palette.
 */
export function TwilightBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden bg-[#1e3a60] pointer-events-none select-none"
    >
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full block"
      >
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1c3b66" />
            <stop offset="28%" stopColor="#3c5477" />
            <stop offset="52%" stopColor="#8e6c7c" />
            <stop offset="72%" stopColor="#eda183" />
            <stop offset="100%" stopColor="#f7c49a" />
          </linearGradient>
          <linearGradient id="lakeGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#46688f" />
            <stop offset="35%" stopColor="#315279" />
            <stop offset="100%" stopColor="#183254" />
          </linearGradient>
          <linearGradient id="pineGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f9c35d" />
            <stop offset="55%" stopColor="#e9844e" />
            <stop offset="100%" stopColor="#8f494c" />
          </linearGradient>
          <linearGradient id="pineCoral" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f3a65c" />
            <stop offset="65%" stopColor="#d06b50" />
            <stop offset="100%" stopColor="#583c58" />
          </linearGradient>
          <linearGradient id="mountainFar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#72708a" />
            <stop offset="100%" stopColor="#4e5874" />
          </linearGradient>
          <linearGradient id="mountainMid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#58617f" />
            <stop offset="100%" stopColor="#344162" />
          </linearGradient>
          <linearGradient id="mountainGlow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#a07b82" />
            <stop offset="100%" stopColor="#555c78" />
          </linearGradient>
        </defs>

        {/* Dusk Sky */}
        <rect x="0" y="0" width="1440" height="625" fill="url(#skyGrad)" />

        {/* Subtle Stars */}
        <g fill="#ffffff" opacity="0.72">
          <circle cx="95" cy="64" r="1.6" />
          <circle cx="178" cy="118" r="1.2" />
          <circle cx="240" cy="48" r="1.8" />
          <circle cx="332" cy="96" r="1.1" />
          <circle cx="428" cy="52" r="1.4" />
          <circle cx="518" cy="126" r="1.2" />
          <circle cx="662" cy="42" r="1.6" />
          <circle cx="790" cy="84" r="1.2" />
          <circle cx="888" cy="46" r="1.7" />
          <circle cx="972" cy="112" r="1.1" />
          <circle cx="1090" cy="60" r="1.5" />
          <circle cx="1185" cy="108" r="1.2" />
          <circle cx="1296" cy="54" r="1.7" />
          <circle cx="1378" cy="116" r="1.3" />
          <circle cx="74" cy="182" r="1.1" />
          <circle cx="1340" cy="176" r="1.2" />
        </g>

        {/* Soft Stylized Horizon Clouds */}
        <g fill="#ffffff" opacity="0.88">
          <path d="M52,164 h138 c-12,-14 -30,-16 -46,-8 c-8,-14 -28,-16 -40,-4 c-16,-6 -36,-2 -52,12 Z" />
          <path d="M225,244 h185 c-15,-12 -38,-14 -56,-6 c-10,-16 -36,-18 -50,-4 c-22,-8 -52,-4 -79,10 Z" />
          <path d="M895,204 h175 c-12,-14 -34,-16 -52,-8 c-14,-16 -40,-16 -52,-4 c-22,-6 -48,-2 -71,12 Z" />
          <path d="M1160,266 h155 c-14,-11 -34,-12 -50,-5 c-10,-13 -32,-14 -45,-3 c-18,-6 -40,-2 -60,8 Z" />
        </g>

        {/* Distant Misty Mountain Range */}
        <path
          d="M0,470 L110,335 Q165,280 230,338 L370,415 L485,320 Q535,285 590,335 L735,445 L890,365 Q950,335 1015,382 L1190,295 Q1280,255 1355,310 L1440,360 L1440,635 L0,635 Z"
          fill="url(#mountainFar)"
          opacity="0.9"
        />

        {/* Secondary Slate Ridge */}
        <path
          d="M0,515 L145,405 Q220,360 300,425 L435,510 L585,435 Q670,395 755,465 L915,525 L1065,420 Q1145,370 1235,435 L1380,485 L1440,455 L1440,635 L0,635 Z"
          fill="url(#mountainMid)"
        />

        {/* Soft Horizon Mist */}
        <rect x="0" y="535" width="1440" height="90" fill="url(#mountainGlow)" opacity="0.22" />

        {/* Distant Pine Silhouette Band */}
        <g fill="#49536f" opacity="0.65">
          <polygon points="365,530 378,440 391,530" />
          <polygon points="392,535 403,465 414,535" />
          <polygon points="418,540 434,420 450,540" />
          <polygon points="455,540 468,472 481,540" />
          <polygon points="960,540 976,445 992,540" />
          <polygon points="996,535 1009,465 1022,535" />
          <polygon points="1032,540 1049,418 1066,540" />
          <polygon points="1072,535 1086,462 1100,535" />
        </g>

        {/* Left Golden & Coral Pine Forest */}
        <g>
          <polygon points="55,610 92,350 129,610" fill="url(#pineCoral)" />
          <polygon points="115,615 150,382 185,615" fill="url(#pineGold)" />
          <polygon points="168,615 210,335 252,615" fill="url(#pineGold)" />
          <polygon points="232,618 268,410 304,618" fill="url(#pineCoral)" />
          <polygon points="278,622 315,438 352,622" fill="url(#pineGold)" opacity="0.92" />
          <polygon points="5,620 42,400 79,620" fill="url(#pineGold)" opacity="0.88" />
        </g>

        {/* Right Golden & Coral Pine Forest */}
        <g>
          <polygon points="1105,620 1142,425 1179,620" fill="url(#pineCoral)" opacity="0.94" />
          <polygon points="1158,620 1198,370 1238,620" fill="url(#pineGold)" />
          <polygon points="1218,618 1258,332 1298,618" fill="url(#pineGold)" />
          <polygon points="1282,618 1322,380 1362,618" fill="url(#pineCoral)" />
          <polygon points="1345,622 1388,358 1431,622" fill="url(#pineGold)" />
        </g>

        {/* Rounded Autumn Plum & Indigo Foreground Trees (Left) */}
        <g>
          <ellipse cx="64" cy="575" rx="68" ry="86" fill="#5e4664" />
          <ellipse cx="148" cy="560" rx="58" ry="96" fill="#7d5263" />
          <ellipse cx="222" cy="586" rx="48" ry="70" fill="#373c61" />
          <ellipse cx="96" cy="600" rx="52" ry="62" fill="#252e4f" />
          <ellipse cx="288" cy="605" rx="42" ry="50" fill="#2f365a" />
          <ellipse cx="168" cy="610" rx="44" ry="42" fill="#1e2a4a" />
        </g>

        {/* Rounded Autumn Plum & Indigo Foreground Trees (Right) */}
        <g>
          <ellipse cx="1376" cy="572" rx="70" ry="88" fill="#5e4664" />
          <ellipse cx="1295" cy="558" rx="60" ry="98" fill="#7d5263" />
          <ellipse cx="1220" cy="588" rx="48" ry="68" fill="#373c61" />
          <ellipse cx="1342" cy="600" rx="52" ry="62" fill="#252e4f" />
          <ellipse cx="1152" cy="605" rx="44" ry="50" fill="#2f365a" />
          <ellipse cx="1265" cy="612" rx="46" ry="42" fill="#1e2a4a" />
        </g>

        {/* Shoreline Dark Rocks / Banks */}
        <path d="M0,618 Q120,582 260,616 Q330,602 420,625 L0,625 Z" fill="#1c304f" />
        <path d="M1020,625 Q1135,600 1240,615 Q1340,584 1440,615 L1440,625 Z" fill="#1c304f" />

        {/* Calm Slate-Blue Lake */}
        <rect x="0" y="622" width="1440" height="278" fill="url(#lakeGrad)" />

        {/* Lake Sunset & Sky Shimmer Reflections */}
        <g opacity="0.28">
          <rect x="520" y="638" width="400" height="8" rx="4" fill="#f3b699" />
          <rect x="440" y="658" width="560" height="10" rx="5" fill="#90b0d0" />
          <rect x="360" y="684" width="720" height="9" rx="4.5" fill="#a8c0d8" />
          <rect x="590" y="712" width="320" height="8" rx="4" fill="#f3b699" opacity="0.65" />
          <rect x="240" y="738" width="960" height="11" rx="5.5" fill="#6f94ba" />
          <rect x="410" y="772" width="610" height="9" rx="4.5" fill="#8aa8c8" />
          <rect x="180" y="808" width="1080" height="12" rx="6" fill="#51769e" />
          <rect x="380" y="846" width="680" height="8" rx="4" fill="#6c8fb4" />
        </g>

        {/* Subtle Dark Shore Reflections */}
        <g opacity="0.32" fill="#12233d">
          <rect x="0" y="622" width="290" height="14" rx="7" />
          <rect x="1150" y="622" width="290" height="14" rx="7" />
          <rect x="40" y="646" width="190" height="10" rx="5" />
          <rect x="1210" y="646" width="190" height="10" rx="5" />
        </g>
      </svg>
    </div>
  );
}
