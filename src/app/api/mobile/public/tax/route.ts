import { NextRequest, NextResponse } from "next/server";
import { resolveTahun } from "@/lib/tahun-aktif";
import { searchPublicTaxData } from "@/app/actions/public-actions";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get("query") || searchParams.get("nop") || "";
    const tahun = await resolveTahun(searchParams.get("tahun"));
    const page = parseInt(searchParams.get("page") || "1");
    
    // Authenticate internal server call without exposing a client-controlled skipTurnstile flag
    const result = await searchPublicTaxData(
      query,
      tahun,
      page,
      20,
      process.env.NEXTAUTH_SECRET
    );

    return NextResponse.json(result, { status: 200, headers: corsHeaders });
  } catch (error) {
    console.error("Mobile Public Tax API Error:", error);
    return NextResponse.json(
      { success: false, message: "Terjadi kesalahan sistem." },
      { status: 500, headers: corsHeaders }
    );
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 200, headers: corsHeaders });
}
