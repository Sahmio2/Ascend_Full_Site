import { redirect } from "next/navigation";
import { assessmentAccess, requireUser } from "@/server/auth";
import { ApiError } from "@/server/http";
import FiveStageAssessment from "@/features/ascend/public-apply/assessment/FiveStageAssessment";

export const metadata = {
  title: "ASCEND · Private Assessment",
  description: "Complete your five-stage assessment for Coach Sahmi El.",
};

export default async function AssessmentPage() {
  let userId: string;
  try {
    userId = await requireUser();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/login");
    throw error;
  }

  if (!(await assessmentAccess(userId)).allowed) redirect("/account");
  return <FiveStageAssessment />;
}
