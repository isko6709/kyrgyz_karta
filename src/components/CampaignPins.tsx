import type { CampaignKind, EventCategory } from '../types';

interface StagePinProps {
  category: EventCategory;
  isSelected: boolean;
  hasCampaign?: boolean;
}

const INK = '#2B2A28';

/**
 * Иллюстрированные значки событий в стиле фэнтези-карты кампаний (Kingdom Rush),
 * адаптированные под светлую архивную палитру атласа.
 */
export function CampaignStagePin({ category, isSelected, hasCampaign = false }: StagePinProps) {
  const size = isSelected ? 38 : 30;

  return (
    <div
      className="relative flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`transition-transform duration-200 ${
          isSelected
            ? 'drop-shadow-[0_4px_6px_rgba(43,42,40,0.38)]'
            : 'drop-shadow-[0_2px_3px_rgba(43,42,40,0.3)]'
        }`}
        aria-hidden="true"
      >
        {isSelected && (
          <circle
            cx="18"
            cy="18"
            r="16.5"
            fill="#F6DF9A"
            fillOpacity="0.32"
            stroke="#C8922A"
            strokeWidth="2"
            strokeDasharray="3 2"
          />
        )}

        {category === 'war' && (
          <g>
            {/* Скрещённые мечи позади щита */}
            <path
              d="M6.5 6.5L12 12M29.5 6.5L24 12"
              stroke="#E2E8F0"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M6.5 6.5L12 12M29.5 6.5L24 12"
              stroke={INK}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M5.5 10L9.5 6M30.5 10L26.5 6"
              stroke="#D99B26"
              strokeWidth="2"
              strokeLinecap="round"
            />
            {/* Геральдический алый щит */}
            <path
              d="M18 6.5L27.5 10V17.5C27.5 23.8 23.3 28.4 18 30.8C12.7 28.4 8.5 23.8 8.5 17.5V10L18 6.5Z"
              fill="#B91C1C"
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            {/* Золотая кайма и перекрестие */}
            <path
              d="M18 9.2L24.8 11.8V17.3C24.8 22 21.8 25.5 18 27.6C14.2 25.5 11.2 22 11.2 17.3V11.8L18 9.2Z"
              fill="#DC2626"
              stroke="#F3C668"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <path
              d="M18 12.2V23.8M13.8 16.5H22.2"
              stroke="#FDF3D7"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </g>
        )}

        {category === 'state' && (
          <g>
            {/* Каменный постамент этапа */}
            <ellipse
              cx="14"
              cy="30"
              rx="6.8"
              ry="2.6"
              fill="#D6CDB8"
              stroke={INK}
              strokeWidth="1.8"
            />
            {/* Древко знамени с золотым навершием */}
            <path d="M12.5 7V29.5" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
            <path d="M12.5 7V29.5" stroke="#8C5B32" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="12.5" cy="6" r="2.6" fill="#F3C668" stroke={INK} strokeWidth="1.7" />
            {/* Развевающийся вымпел государства */}
            <path
              d="M14 8.5C19 7.8 23.5 10.6 29 9.2L25.5 14.3L29.5 19C23.5 20 19 17.8 14 18.5V8.5Z"
              fill="#1D5C8A"
              stroke={INK}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {/* Светлый блик и корона-эмблема */}
            <path
              d="M16.2 11.3C19.5 11 22.2 12.2 24.5 11.8"
              stroke="#93C5FD"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            <circle cx="19.5" cy="14" r="1.7" fill="#F3C668" />
          </g>
        )}

        {category === 'trade' && (
          <g>
            {/* Золотой караванный медальон */}
            <circle
              cx="18"
              cy="18"
              r="11.5"
              fill="#D49B2A"
              stroke={INK}
              strokeWidth="2.1"
            />
            <circle
              cx="18"
              cy="18"
              r="8.4"
              fill="#F7E1A0"
              stroke="#9C6A15"
              strokeWidth="1.2"
            />
            {/* Звезда компаса */}
            <path
              d="M18 11.2L19.9 16.1L24.8 18L19.9 19.9L18 24.8L16.1 19.9L11.2 18L16.1 16.1L18 11.2Z"
              fill="#B45309"
              stroke={INK}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            <circle cx="18" cy="18" r="1.6" fill="#FFFBEB" stroke={INK} strokeWidth="1" />
          </g>
        )}

        {category === 'culture' && (
          <g>
            {/* Свиток на пергаменте */}
            <rect
              x="9.5"
              y="7.5"
              width="17"
              height="21"
              rx="3"
              fill="#FBF3DE"
              stroke={INK}
              strokeWidth="2"
            />
            <rect
              x="8"
              y="6.5"
              width="20"
              height="4.2"
              rx="2.1"
              fill="#E7D7B5"
              stroke={INK}
              strokeWidth="1.8"
            />
            <rect
              x="8"
              y="25.3"
              width="20"
              height="4.2"
              rx="2.1"
              fill="#E7D7B5"
              stroke={INK}
              strokeWidth="1.8"
            />
            <path
              d="M13 15H23M13 18.5H21.5"
              stroke="#6B5E4E"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
            {/* Сургучная печать */}
            <circle cx="22.5" cy="22" r="3" fill="#B91C1C" stroke={INK} strokeWidth="1.3" />
          </g>
        )}

        {category === 'society' && (
          <g>
            {/* Медальон тундука (купол юрты) */}
            <circle
              cx="18"
              cy="18"
              r="11.2"
              fill="#1E6F78"
              stroke={INK}
              strokeWidth="2.1"
            />
            <circle
              cx="18"
              cy="18"
              r="7.4"
              fill="#FBF6E8"
              stroke="#F3C668"
              strokeWidth="1.4"
            />
            <path
              d="M12.5 15.5C16 18 20 18 23.5 15.5M12.5 20.5C16 18 20 18 23.5 20.5M18 11.2V24.8"
              stroke="#9C2A1B"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
        )}

        {category === 'economy' && (
          <g>
            {/* Гильдейский щит достатка */}
            <path
              d="M18 6.8L27 10.4V18.2C27 23.9 23.1 28.2 18 30.4C12.9 28.2 9 23.9 9 18.2V10.4L18 6.8Z"
              fill="#B45309"
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M18 11.5C20.8 14 20.8 20.5 18 24.5C15.2 20.5 15.2 14 18 11.5Z"
              fill="#FDE68A"
              stroke={INK}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path d="M18 12.8V24" stroke="#92400E" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        )}

        {category === 'tragedy' && (
          <g>
            {/* Тёмно-аспидный мемориальный щит */}
            <path
              d="M18 7L27 10.5V18C27 23.7 23.1 28.1 18 30.3C12.9 28.1 9 23.7 9 18V10.5L18 7Z"
              fill="#4B4845"
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M19.5 10.5L16 17L19.5 20L17 26.5"
              stroke="#F59E0B"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Золотая звезда-индикатор активного похода/маршрута */}
        {hasCampaign && !isSelected && (
          <g>
            <circle cx="28.5" cy="7.5" r="4.3" fill="#F3C668" stroke={INK} strokeWidth="1.5" />
            <circle cx="28.5" cy="7.5" r="1.6" fill="#B91C1C" />
          </g>
        )}
      </svg>
    </div>
  );
}

/**
 * Компактная метка исходного лагеря / пункта выхода похода.
 */
export function CampOriginPin({ color = '#B91C1C' }: { color?: string }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="drop-shadow-[0_2px_2px_rgba(43,42,40,0.3)]"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" fill="#FBF6E8" stroke={INK} strokeWidth="2" />
      <circle cx="12" cy="12" r="6.8" fill={color} fillOpacity="0.16" />
      {/* Шатёр / лагерь */}
      <path
        d="M6.5 16.2L12 7.5L17.5 16.2H6.5Z"
        fill={color}
        stroke={INK}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M12 11.8L10.3 16.2H13.7L12 11.8Z" fill="#FBF6E8" />
    </svg>
  );
}

/**
 * Направленный авангард похода / каравана, движущийся вдоль маршрута.
 */
export function MarchingVanguardSvg({
  color = '#B91C1C',
  kind = 'campaign',
}: {
  color?: string;
  kind?: CampaignKind;
}) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="drop-shadow-[0_2px_3px_rgba(43,42,40,0.35)]"
      aria-hidden="true"
    >
      {kind === 'trade' ? (
        <path
          d="M12 3.5L18.5 18L12 14.5L5.5 18L12 3.5Z"
          fill="#F3C668"
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M12 3L19.5 19L12 15L4.5 19L12 3Z"
          fill={color}
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      <circle cx="12" cy="11.5" r="1.6" fill="#FBF6E8" />
    </svg>
  );
}
