import { ArrowLeft, CalendarPlus, Clock } from "lucide-react";
import Link from "next/link";
import { PublicBookAppointmentLink } from "@/components/brand/PublicBookAppointmentLink";
import { publicButtonClass } from "@/components/brand/publicButtonStyles";
import { Card, CardContent } from "@/components/ui/card";
import type { PublicService } from "../types/clinicService";
import { formatClinicServicePrice } from "../formatClinicServicePrice";

export function PublicServiceDetail({ service }: { service: PublicService }) {
  return (
    <article>
      <Link
        className="inline-flex items-center gap-2 rounded-sm text-base font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
        href="/services"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Tất cả dịch vụ
      </Link>

      <h1 className="mt-4 max-w-4xl text-2xl leading-tight font-semibold tracking-tight wrap-anywhere lg:text-4xl">
        {service.name}
      </h1>

      <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,13fr)_minmax(0,7fr)] lg:gap-6">
        <Card
          role="region"
          aria-labelledby="service-booking-title"
          className="min-w-0 rounded-lg border py-0 ring-0 lg:sticky lg:top-40 lg:col-start-2 lg:row-start-1 xl:top-28"
        >
          <CardContent className="p-5 sm:p-6">
            <h2 className="text-lg font-semibold" id="service-booking-title">
              Thông tin đặt lịch
            </h2>
            <dl className="mt-4 grid gap-4">
              <div>
                <dt className="text-sm text-muted-foreground">Giá dịch vụ</dt>
                <dd className="mt-1 text-2xl font-semibold wrap-anywhere text-primary tabular-nums">
                  {formatClinicServicePrice(service.price)}
                </dd>
              </div>
              <div className="grid gap-1 border-t pt-4">
                <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Clock aria-hidden className="size-4 shrink-0" />
                  Thời lượng dự kiến
                </dt>
                <dd className="text-base font-medium">
                  {Number.isInteger(service.durationMinutes) &&
                  service.durationMinutes > 0
                    ? `${service.durationMinutes} phút`
                    : "Đang cập nhật"}
                </dd>
              </div>
            </dl>
            {service.onlineBookable === true ? (
              <PublicBookAppointmentLink
                className={publicButtonClass("primary") + " mt-5 w-full"}
              >
                <CalendarPlus aria-hidden />
                Đặt lịch khám
              </PublicBookAppointmentLink>
            ) : null}
          </CardContent>
        </Card>

        <div className="grid min-w-0 gap-4 lg:col-start-1 lg:row-start-1">
          <Card
            role="region"
            aria-labelledby="service-introduction-title"
            className="rounded-lg border py-0 ring-0"
          >
            <CardContent className="p-5 sm:p-6">
              <h2
                className="text-lg font-semibold"
                id="service-introduction-title"
              >
                Giới thiệu dịch vụ
              </h2>
              {service.description?.trim() ? (
                <p className="mt-3 text-base leading-7 wrap-anywhere whitespace-pre-line">
                  {service.description}
                </p>
              ) : (
                <p className="mt-3 text-base leading-7 text-muted-foreground">
                  Chưa có mô tả cho dịch vụ này.
                </p>
              )}
            </CardContent>
          </Card>
          {service.patientNote?.trim() ? (
            <Card
              role="region"
              aria-labelledby="service-notes-title"
              className="rounded-lg border py-0 ring-0"
            >
              <CardContent className="p-5 sm:p-6">
                <h2 className="text-lg font-semibold" id="service-notes-title">
                  Lưu ý cho bệnh nhân
                </h2>
                <p className="mt-3 text-base leading-7 wrap-anywhere whitespace-pre-line">
                  {service.patientNote}
                </p>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </article>
  );
}
