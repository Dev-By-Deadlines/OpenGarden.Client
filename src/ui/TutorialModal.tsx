import { createPortal } from "react-dom";
import { PLANT_COLORS, colorToCss } from "../world/palette";

interface TutorialModalProps {
  onClose: () => void;
}

const STEPS = [
  {
    title: "Plant pixels",
    text: "Choose a color and plant a pixel on the shared canvas.",
  },
  {
    title: "Let them grow",
    text: "Your pixels need time to grow before they're ready.",
  },
  {
    title: "Harvest and repeat",
    text: "Collect seeds from ripe pixels and keep growing your garden.",
  },
];

// [column, row, plantTypeId]
const CLUSTER: Array<[number, number, number]> = [
  [3, 3, 4],
  [4, 3, 4],
  [3, 4, 4],
  [4, 4, 5],
  [4, 2, 3],
  [5, 4, 2],
  [2, 3, 8],
  [3, 5, 11],
  [5, 3, 1],
  [4, 5, 7],
  [2, 4, 10],
  [5, 2, 3],
];

const CELL = 10;
const GRID = 8;

function PixelCluster() {
  return (
    <svg
      width={GRID * CELL}
      height={GRID * CELL}
      viewBox={`0 0 ${GRID * CELL} ${GRID * CELL}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="mb-3"
    >
      {CLUSTER.map(([col, row, typeId]) => (
        <rect
          key={`${col},${row}`}
          x={col * CELL}
          y={row * CELL}
          width={CELL}
          height={CELL}
          fill={colorToCss(PLANT_COLORS[typeId].color)}
        />
      ))}
    </svg>
  );
}

export function TutorialModal({ onClose }: TutorialModalProps) {
  // Rendered into <body> so no parent can clip it or stack above it.
  // Colors are plain rgba/hex so old mobile browsers can't drop them.
  return createPortal(
    <div
      className="fixed inset-0 flex items-center justify-center p-4"
      style={{ zIndex: 1000, backgroundColor: "rgba(0,0,0,0.6)" }}
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-xl border border-white/10 p-5 shadow-xl sm:p-6"
        style={{ backgroundColor: "#171a21" }}
        onClick={(e) => e.stopPropagation()}
      >
        <PixelCluster />
        <div className="text-xl font-bold sm:text-2xl">Welcome to OpenGarden</div>
        <div className="mt-1 text-sm font-bold text-white/80">
          A garden made of pixels.
        </div>
        <div className="mt-1 text-sm text-white/60">
          Every pixel starts small. Together, they grow into something bigger.
        </div>

        <ol className="mt-5 flex flex-col gap-4">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-sm font-bold">
                {i + 1}
              </div>
              <div>
                <div className="font-bold">{step.title}</div>
                <div className="text-sm text-white/60">{step.text}</div>
              </div>
            </li>
          ))}
        </ol>

        <button
          onClick={onClose}
          className="mt-6 w-full rounded-lg border border-white/15 bg-white/10 px-4 py-2 font-bold transition hover:border-white/30 hover:bg-white/20"
        >
          Start growing
        </button>
      </div>
    </div>,
    document.body,
  );
}
