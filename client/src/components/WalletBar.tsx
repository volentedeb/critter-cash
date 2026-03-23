import { FEATURES } from "@/lib/features";
import { useGoldCoins, useSweepsCoins } from "@/hooks/use-coins";

function formatNumber(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

export default function WalletBar() {
  const [gc] = useGoldCoins();
  const [sc] = useSweepsCoins();

  return (
    <div className="flex items-center gap-2 rounded-2xl bg-black/40 px-3 py-2 text-white shadow-lg">
      <div className="rounded-xl bg-yellow-400/20 px-3 py-1 text-sm font-semibold">
        GC {formatNumber(gc)}
      </div>

      {FEATURES.sweepsCoinsEnabled && (
        <div className="rounded-xl bg-cyan-400/20 px-3 py-1 text-sm font-semibold">
          SC {formatNumber(sc)}
        </div>
      )}
    </div>
  );
}
