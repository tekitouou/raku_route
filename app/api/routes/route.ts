import { NextResponse } from "next/server";

type RouteCandidate = {
  id: number;
  title: string;
  durationMinutes: number;
  transfers: number;
  walkMinutes: number;
  fareYen: number;
};

// TODO: Transit API接続後は、このモック候補を実データに置き換える
const mockRoutes: RouteCandidate[] = [
  {
    id: 1,
    title: "最速ルート",
    durationMinutes: 42,
    transfers: 2,
    walkMinutes: 8,
    fareYen: 430,
  },
  {
    id: 2,
    title: "楽そうルート",
    durationMinutes: 49,
    transfers: 0,
    walkMinutes: 3,
    fareYen: 520,
  },
  {
    id: 3,
    title: "安めルート",
    durationMinutes: 55,
    transfers: 1,
    walkMinutes: 10,
    fareYen: 390,
  },
];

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

  return NextResponse.json({
    origin,
    destination,
    routes: mockRoutes,
  });
}
