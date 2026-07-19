import { NextResponse } from "next/server";

const TRANSIT_API_BASE_URL = "https://api.transit.ls8h.com";

// guidance/plan の option を、画面表示に必要な項目だけへ整形した型
type RouteCandidate = {
  id: number;
  title: string;
  durationMinutes: number;
  transfers: number;
  walkMinutes: number;
  fareYen: number | null;
};

type StationEndpoint = {
  name: string;
  endpoint: string;
};

type StationPlace = {
  name?: unknown;
  endpoint: string;
};

class RouteApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function toOptionalFiniteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isStationPlace(value: unknown): value is StationPlace {
  return (
    isRecord(value) &&
    value.kind === "station" &&
    typeof value.endpoint === "string"
  );
}

function isGeoEndpoint(endpoint: string) {
  return endpoint.startsWith("geo:");
}

async function resolveStationEndpoint(query: string): Promise<StationEndpoint> {
  const params = new URLSearchParams({
    q: query,
    limit: "5",
  });
  const response = await fetch(
    `${TRANSIT_API_BASE_URL}/api/v1/places/suggest?${params}`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    throw new RouteApiError(`${query} の駅候補を取得できませんでした。`, 502);
  }

  const data: unknown = await response.json();
  const places = isRecord(data) && Array.isArray(data.places) ? data.places : [];
  const stationPlaces = places.filter(isStationPlace);

  // places/suggest は geo: 候補を先に返すことがあるため、駅IDを優先し、ない場合だけ geo: を使う
  const station =
    stationPlaces.find((place) => !isGeoEndpoint(place.endpoint)) ??
    stationPlaces[0];

  if (station === undefined) {
    throw new RouteApiError(`${query} に一致する駅が見つかりませんでした。`, 404);
  }

  return {
    name: typeof station.name === "string" ? station.name : query,
    endpoint: station.endpoint,
  };
}

function toRouteCandidate(option: unknown, index: number): RouteCandidate {
  const optionRecord = isRecord(option) ? option : {};
  const metrics = isRecord(optionRecord.metrics) ? optionRecord.metrics : {};
  const fare = isRecord(metrics.fare) ? metrics.fare : {};
  const fareYen =
    toOptionalFiniteNumber(fare.ic) ?? toOptionalFiniteNumber(fare.ticket);

  return {
    id: index + 1,
    title: optionRecord.recommended === true ? "おすすめルート" : `ルート${index + 1}`,
    durationMinutes: Math.ceil(toFiniteNumber(metrics.durationSecs) / 60),
    transfers: toFiniteNumber(metrics.transferCount),
    walkMinutes: Math.ceil(toFiniteNumber(metrics.walkSecs) / 60),
    fareYen,
  };
}

async function fetchRouteCandidates(
  fromEndpoint: string,
  toEndpoint: string
): Promise<RouteCandidate[]> {
  const params = new URLSearchParams({
    from: fromEndpoint,
    to: toEndpoint,
    numItineraries: "3",
  });
  const response = await fetch(
    `${TRANSIT_API_BASE_URL}/api/v1/guidance/plan?${params}`,
    { cache: "no-store" }
  );

  if (!response.ok) {
    throw new RouteApiError("経路候補を取得できませんでした。", 502);
  }

  const data: unknown = await response.json();
  const options = isRecord(data) && Array.isArray(data.options) ? data.options : [];
  const routes = options
    .slice(0, 3)
    .map((option, index) => toRouteCandidate(option, index));

  if (routes.length === 0) {
    throw new RouteApiError("経路候補が見つかりませんでした。", 404);
  }

  return routes;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const origin = typeof body?.origin === "string" ? body.origin.trim() : "";
  const destination =
    typeof body?.destination === "string" ? body.destination.trim() : "";

  if (origin === "" || destination === "") {
    return NextResponse.json(
      { error: "出発地と目的地を入力してください。" },
      { status: 400 }
    );
  }

  try {
    const [fromStation, toStation] = await Promise.all([
      resolveStationEndpoint(origin),
      resolveStationEndpoint(destination),
    ]);
    const routes = await fetchRouteCandidates(
      fromStation.endpoint,
      toStation.endpoint
    );

    return NextResponse.json({
      origin: fromStation.name,
      destination: toStation.name,
      routes,
    });
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "経路候補を取得できませんでした。",
      },
      { status: error instanceof RouteApiError ? error.status : 502 }
    );
  }
}
