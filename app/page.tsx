"use client";

import { type SubmitEvent, useState } from "react";

type Route = {
  id: number;
  title: string;
  durationMinutes: number;
  transfers: number;
  walkMinutes: number;
  fareYen: number | null;
};

type RoutesResponse = {
  origin?: string;
  destination?: string;
  routes?: Route[];
  error?: string;
};

function calculateEaseScore(route: Route, fastestMinutes: number) {
  const delayMinutes = route.durationMinutes - fastestMinutes;

  // 乗換・徒歩時間・最速との差分を減点して、楽さを100点満点で評価する
  return Math.max(
    0,
    100 - route.transfers * 20 - route.walkMinutes * 2 - delayMinutes
  );
}

function getReason(route: Route, fastestMinutes: number) {
  const delayMinutes = route.durationMinutes - fastestMinutes;

  if (route.transfers === 0) {
    return `${delayMinutes}分遅いですが、乗換なしで楽そうです。`;
  }

  if (route.walkMinutes <= 5) {
    return "徒歩が短めなので、疲れにくそうです。";
  }

  return "所要時間・乗換・徒歩時間のバランスで評価しています。";
}

export default function Home() {
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [submittedRoute, setSubmittedRoute] = useState<{
    origin: string;
    destination: string;
  } | null>(null);
  const [routeCandidates, setRouteCandidates] = useState<Route[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  const canSearch = origin.trim() !== "" && destination.trim() !== "";
  const fastestMinutes =
    routeCandidates.length > 0
      ? Math.min(...routeCandidates.map((route) => route.durationMinutes))
      : 0;

  const sortedRoutes = [...routeCandidates].sort((a, b) => {
    return (
      calculateEaseScore(b, fastestMinutes) -
      calculateEaseScore(a, fastestMinutes)
    );
  });

  async function handleSearch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedOrigin = origin.trim();
    const trimmedDestination = destination.trim();

    if (trimmedOrigin === "" || trimmedDestination === "") {
      setErrorMessage("出発地と目的地を入力してください。");
      return;
    }

    setIsSearching(true);
    setErrorMessage("");

    try {
      const response = await fetch("/api/routes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          origin: trimmedOrigin,
          destination: trimmedDestination,
        }),
      });
      const data = (await response.json()) as RoutesResponse;

      if (!response.ok) {
        throw new Error(data.error ?? "経路候補を取得できませんでした。");
      }

      setSubmittedRoute({
        origin: data.origin ?? trimmedOrigin,
        destination: data.destination ?? trimmedDestination,
      });
      
      // APIレスポンスの候補を画面表示用のstateに保持する
      setRouteCandidates(data.routes ?? []);
    } catch (error) {
      setSubmittedRoute(null);
      setRouteCandidates([]);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "経路候補を取得できませんでした。"
      );
    } finally {
      setIsSearching(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 p-8 text-gray-900">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-bold">楽ルート</h1>
        <p className="mt-3 text-gray-600">
          最速じゃなくて、楽そうなルートを探すアプリ。
        </p>

        <form
          className="mt-8 rounded-xl bg-white p-6 shadow-sm"
          onSubmit={handleSearch}
        >
          <div className="grid gap-4 md:grid-cols-2">
            <input
              className="rounded border p-3 text-gray-900 placeholder:text-gray-400"
              onChange={(event) => setOrigin(event.target.value)}
              placeholder="出発地"
              value={origin}
            />
            <input
              className="rounded border p-3 text-gray-900 placeholder:text-gray-400"
              onChange={(event) => setDestination(event.target.value)}
              placeholder="目的地"
              value={destination}
            />
          </div>

          <button
            className="mt-4 rounded bg-black px-5 py-3 text-white disabled:cursor-not-allowed disabled:bg-gray-300"
            disabled={!canSearch || isSearching}
            type="submit"
          >
            {isSearching ? "検索中..." : "検索する"}
          </button>

          {errorMessage !== "" ? (
            <p className="mt-3 text-sm text-red-600">{errorMessage}</p>
          ) : null}

          {submittedRoute ? (
            <p className="mt-3 text-sm text-gray-600">
              {submittedRoute.origin} から {submittedRoute.destination}
              までの候補を表示しています。
            </p>
          ) : null}
        </form>

        {sortedRoutes.length > 0 ? (
          <section className="mt-8 space-y-4">
            {sortedRoutes.map((route) => {
              const score = calculateEaseScore(route, fastestMinutes);

              return (
                <div key={route.id} className="rounded-xl bg-white p-6 shadow-sm">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold">{route.title}</h2>
                      <p className="mt-2 text-gray-600">
                        {getReason(route, fastestMinutes)}
                      </p>
                    </div>

                    <div className="text-right">
                      <div className="text-2xl font-bold">{score}点</div>
                      <div className="text-sm text-gray-500">楽さスコア</div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                    <div>所要時間：{route.durationMinutes}分</div>
                    <div>乗換：{route.transfers}回</div>
                    <div>徒歩：{route.walkMinutes}分</div>
                    <div>
                      運賃：
                      {route.fareYen === null ? "不明" : `${route.fareYen}円`}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        ) : null}

        <p className="mt-8 text-xs text-gray-500">
          本サービスは非公式の補助ツールです。駅候補・所要時間・徒歩時間・運賃は目安として表示しています。実際の移動では交通事業者の公式情報を確認してください。
        </p>
      </div>
    </main>
  );
}
