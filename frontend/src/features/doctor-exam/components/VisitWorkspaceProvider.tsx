"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAdminRemoteData } from "@/hooks/useAdminRemoteData";
import { getDoctorExamApi } from "../api/doctorExamApi";
import type { ParaclinicalOrder, VisitContext } from "../types/doctorExam";
import { ResultSheetPanel } from "./ResultSheetPanel";
import { DoctorLoadState } from "./DoctorLoadState";
import { useDoctorDemoMode } from "../hooks/useDoctorData";

// Một lượt tải duy nhất cho thông tin bệnh nhân/lượt khám, dùng chung cho header và mọi tab
// của workspace (tránh mỗi tab tự gọi lại danh sách lịch hẹn). Cũng giữ hai thứ mà BE chưa cho
// đọc lại được, để chúng không biến mất khi bác sĩ chuyển tab:
//  - chỉ định lâm sàng vừa gửi (BE chưa liệt kê được chỉ định theo lượt);
//  - kết luận hình ảnh đã gửi hoàn tất nhưng BE chưa phát hành (phát hành chạy bất đồng bộ).

type VisitWorkspaceValue = {
  visitId: string;
  context: VisitContext | undefined;
  isCalledInRoom: boolean;
  loading: boolean;
  error: unknown;
  refresh: () => void;
  submittedOrders: readonly ParaclinicalOrder[];
  addSubmittedOrders: (orders: ParaclinicalOrder[]) => void;
  dropSubmittedOrder: (orderId: string) => void;
  /** Mã yêu cầu ảnh đã hoàn tất kết luận nhưng chưa thấy phát hành. */
  completedFindings: ReadonlySet<string>;
  markFindingsCompleted: (requestId: string) => void;
  /** Bộ đếm đồng bộ giữa các khối trên cùng màn hình (Khám, Cận lâm sàng, Điều trị, Hoàn tất). */
  examinationRevision: number;
  notifyExaminationChanged: () => void;
  ordersRevision: number;
  notifyOrdersChanged: () => void;
};

const WorkspaceContext = createContext<VisitWorkspaceValue | null>(null);

export function VisitWorkspaceProvider({
  visitId,
  children,
}: {
  visitId: string;
  children: ReactNode;
}) {
  const demo = useDoctorDemoMode();
  const { data, error, loading, refresh } = useAdminRemoteData(
    useCallback(
      (signal) => getDoctorExamApi().getVisitContext(visitId, signal),
      [visitId],
    ),
    { keepDataOnRefresh: true },
  );
  const [calledVisitId, setCalledVisitId] = useState<string | null>(null);
  useEffect(() => {
    if (demo || data?.status !== "WAITING_FOR_EXAMINATION") return;
    const controller = new AbortController();
    const api = getDoctorExamApi();
    api
      .getCurrentRoomId(controller.signal)
      .then((roomId) =>
        roomId ? api.listRoomQueue(roomId, undefined, controller.signal) : [],
      )
      .then((entries) => {
        if (controller.signal.aborted) return;
        const called = entries.some(
          (entry) => entry.visitId === visitId && entry.status === "CALLED",
        );
        setCalledVisitId(called ? visitId : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCalledVisitId(null);
      });
    return () => controller.abort();
  }, [demo, data?.status, visitId]);
  const isCalledInRoom = demo || calledVisitId === visitId;
  const [submittedOrders, setSubmitted] = useState<ParaclinicalOrder[]>([]);
  const [completedFindings, setCompleted] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [examinationRevision, setExaminationRevision] = useState(0);
  const [ordersRevision, setOrdersRevision] = useState(0);
  const addSubmittedOrders = useCallback(
    (orders: ParaclinicalOrder[]) => setSubmitted((cur) => [...cur, ...orders]),
    [],
  );
  const dropSubmittedOrder = useCallback(
    (orderId: string) =>
      setSubmitted((cur) => cur.filter((order) => order.id !== orderId)),
    [],
  );
  const markFindingsCompleted = useCallback(
    (requestId: string) => setCompleted((cur) => new Set(cur).add(requestId)),
    [],
  );
  const notifyExaminationChanged = useCallback(
    () => setExaminationRevision((n) => n + 1),
    [],
  );
  const notifyOrdersChanged = useCallback(
    () => setOrdersRevision((n) => n + 1),
    [],
  );
  const value = useMemo(
    () => ({
      visitId,
      context: data,
      isCalledInRoom,
      loading,
      error,
      refresh,
      submittedOrders,
      addSubmittedOrders,
      dropSubmittedOrder,
      completedFindings,
      markFindingsCompleted,
      examinationRevision,
      notifyExaminationChanged,
      ordersRevision,
      notifyOrdersChanged,
    }),
    [
      visitId,
      data,
      isCalledInRoom,
      loading,
      error,
      refresh,
      submittedOrders,
      addSubmittedOrders,
      dropSubmittedOrder,
      completedFindings,
      markFindingsCompleted,
      examinationRevision,
      notifyExaminationChanged,
      ordersRevision,
      notifyOrdersChanged,
    ],
  );
  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useVisitWorkspace(): VisitWorkspaceValue {
  const value = useContext(WorkspaceContext);
  if (!value)
    throw new Error("useVisitWorkspace chỉ dùng trong VisitWorkspaceProvider.");
  return value;
}

export function VisitWorkspaceContent({ children }: { children: ReactNode }) {
  const { visitId, context, loading, error, refresh } = useVisitWorkspace();
  const demo = useDoctorDemoMode();
  if (error || !context)
    return <DoctorLoadState loading={loading} error={error} retry={refresh} />;
  if (!demo && context.status === "COMPLETED")
    return <ResultSheetPanel visitId={visitId} />;
  return children;
}

/**
 * Gộp danh sách chỉ định chuẩn từ BE với phản hồi vừa gửi trong lúc tải lại và kết luận chờ phát hành.
 * Dùng chung cho tab Cận lâm sàng và điều kiện hoàn tất, để hai nơi nhìn cùng một danh sách.
 */
export function mergeWorkspaceOrders(
  loaded: readonly ParaclinicalOrder[],
  submitted: readonly ParaclinicalOrder[],
  completedFindings: ReadonlySet<string>,
): ParaclinicalOrder[] {
  const extra = submitted.filter((s) => !loaded.some((o) => o.id === s.id));
  return [...loaded, ...extra].map((order) =>
    order.imaging &&
    completedFindings.has(order.imaging.requestId) &&
    !order.imaging.findingsCompleted
      ? {
          ...order,
          statusNote: "Đã gửi kết luận, chờ phát hành",
          imaging: { ...order.imaging, findingsCompleted: true },
        }
      : order,
  );
}
