import { NextRequest, NextResponse } from "next/server";
import { getSurveys, createSurvey } from "@/lib/db/surveys";
import { createQuestion, type QuestionData, type QuestionType } from "@/lib/db/questions";
import { getDb } from "@/lib/db";

export async function GET() {
  try {
    const surveys = getSurveys();
    return NextResponse.json(surveys);
  } catch (error) {
    console.error("获取登记表列表失败:", error);
    return NextResponse.json({ error: "获取登记表列表失败" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { title, description, redirect_url, questions } = body;

    if (!title || !title.trim()) {
      return NextResponse.json({ error: "标题不能为空" }, { status: 400 });
    }

    // 事务：题目写入失败时整单回滚，不留空登记表壳
    const survey = getDb().transaction(() => {
      const created = createSurvey({ title: title.trim(), description, redirect_url });
      if (questions && Array.isArray(questions)) {
        questions.forEach((q: Partial<QuestionData> & { type: QuestionType; title: string }, i: number) => {
          createQuestion(created.id, { ...q, order: i });
        });
      }
      return created;
    })();

    return NextResponse.json(survey, { status: 201 });
  } catch (error) {
    console.error("创建登记表失败:", error);
    return NextResponse.json({ error: "创建登记表失败" }, { status: 500 });
  }
}
