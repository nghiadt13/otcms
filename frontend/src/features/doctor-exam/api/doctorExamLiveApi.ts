import type { DoctorExamApi } from "./doctorExamApi";
import * as clinical from "./doctorExamLiveClinical";
import * as orders from "./doctorExamLiveOrders";
import * as queue from "./doctorExamLiveQueue";
import * as visits from "./doctorExamLiveVisits";
import * as prescription from "./doctorExamLivePrescription";
import * as records from "./doctorExamLivePastRecords";
import * as resultSheets from "./doctorExamLiveResultSheets";
import * as roomQueue from "./doctorExamLiveRoomQueue";

// Live Clinical/Diagnostic integration. Laboratory results remain unavailable.

export const doctorLiveApi: DoctorExamApi = {
  capabilities: {
    laboratoryOrders: true,
    orderListing: true,
    prescriptions: true,
    pastRecords: true,
    resultSheet: true,
    startExamination: true,
    findingsReportPdfRequired: false, // UC-50 AF2: the PDF report is optional
  },
  listTodayPatients: queue.listTodayPatients,
  getCurrentRoomId: roomQueue.getCurrentRoomId,
  listRoomQueue: roomQueue.listRoomQueue,
  callNextPatient: roomQueue.callNextPatient,
  markQueueEntryAbsent: roomQueue.markQueueEntryAbsent,
  getVisitContext: queue.getVisitContext,
  startExamination: queue.startExamination,
  finishVisit: queue.finishVisit,
  getMedicalHistory: visits.getMedicalHistory,
  saveMedicalHistory: visits.saveMedicalHistory,
  listPatientAppointments: visits.listPatientAppointments,
  getExamination: clinical.getExamination,
  saveExamination: clinical.saveExamination,
  getAdvice: clinical.getAdvice,
  saveAdvice: clinical.saveAdvice,
  listCatalog: orders.listCatalog,
  listOrders: orders.listOrders,
  submitOrders: orders.submitOrders,
  cancelOrder: orders.cancelOrder,
  saveFindings: orders.saveFindings,
  completeFindings: orders.completeFindings,
  listLabResults: orders.listLabResults,
  assessLabResult: orders.assessLabResult,
  getPrescription: prescription.getPrescription,
  savePrescription: prescription.savePrescription,
  listPastVisits: records.listPastVisits,
  listPastVisitsPage: records.listPastVisitsPage,
  listResultSheets: resultSheets.listResultSheets,
  amendResult: resultSheets.amendResult,
};
