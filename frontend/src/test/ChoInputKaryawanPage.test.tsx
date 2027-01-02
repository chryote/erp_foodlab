import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import * as apiClient from "@/api/client";
import ChoInputKaryawanPage from "@/modules/CHO/pages/input_karyawan";
import { DEFAULT_CHO_ENUMS } from "@/lib/choResources";
import { resolveDocumentUrl } from "@/lib/utils";

vi.mock("@/api/client");

describe("Input Karyawan page", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const employee: apiClient.Employee = {
      id: 501,
      company_id: 21,
      employee_position_id: 1,
      employment_status_id: 2,
      employee_attendance_code: "NADIA-501",
      name: "Nadia Analis",
      nickname: "Nadia",
      email: "nadia@example.test",
      phone: "08123456789",
      photo_url: "/documents/nadia.jpg",
      nik_ktp: "1234567890123456",
      birth_place: "Jakarta",
      birth_date: "1995-05-10",
      gender: "perempuan",
      religion: "islam",
      employee_position: { id: 1, name: "Analis" },
      employment_status: { id: 2, name: "Tetap" },
      documents: [
        {
          id: 7,
          employee_id: 501,
          document_type: "ktp",
          file_url: "/documents/nadia-ktp.pdf",
        },
        {
          id: 8,
          employee_id: 501,
          document_type: "ktp",
          file_url: "/documents/nadia-ktp.jpg",
        },
        {
          id: 9,
          employee_id: 501,
          document_type: "cv",
          file_url: "http://localhost:8000/storage/nadia-cv.docx",
        },
      ],
    };

    vi.mocked(apiClient.fetchCompanies).mockResolvedValue({
      data: [{ id: 21, name: "FoodLab", series: 1 }],
      meta: { count: 1 },
    });
    vi.mocked(apiClient.fetchEmployees).mockResolvedValue({
      data: [employee],
      meta: { count: 1, total: 1, page: 1, per_page: 50, last_page: 1 },
    });
    vi.mocked(apiClient.fetchChoEnums).mockResolvedValue({
      data: DEFAULT_CHO_ENUMS,
    });
  });

  it("shows the employee list columns and opens the employee detail view", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/cho/21/input_karyawan"]}>
          <Routes>
            <Route
              path="/cho/:companyId/input_karyawan"
              element={<ChoInputKaryawanPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    for (const header of ["Nama Karyawan", "Jabatan", "Status", "Dokumen"]) {
      expect(
        await screen.findByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    for (const hiddenHeader of ["NIK KTP", "Kode Absensi", "Tanggal Lahir"]) {
      expect(
        screen.queryByRole("columnheader", { name: hiddenHeader }),
      ).not.toBeInTheDocument();
    }

    expect(await screen.findByText("Analis")).toBeInTheDocument();
    expect(screen.getByText("Tetap")).toBeInTheDocument();
    expect(apiClient.fetchEmployees).toHaveBeenCalledWith(
      expect.objectContaining({ company_id: 21 }),
    );

    const detailButton = screen.getByTestId("input-karyawan-detail-501");
    expect(detailButton).toHaveAttribute(
      "aria-label",
      "Lihat detail Nadia Analis",
    );
    expect(detailButton).toHaveClass("h-8", "w-8", "p-0");
    expect(screen.getByTestId("input-karyawan-edit-501")).toHaveClass(
      "h-8",
      "w-8",
      "p-0",
    );
    expect(screen.getByTestId("input-karyawan-delete-501")).toHaveClass(
      "h-8",
      "w-8",
      "p-0",
    );
    fireEvent.click(detailButton);

    const details = await screen.findByTestId("input-karyawan-detail-modal");
    expect(details).toHaveTextContent("Nadia Analis");
    expect(details).not.toHaveTextContent("Kode Absensi");
    expect(details).toHaveTextContent("Kode Presensi");
    expect(details).toHaveTextContent("Tempat, Tanggal Lahir");
    expect(details).toHaveTextContent("Jakarta, 10-05-1995");
    expect(details).toHaveTextContent("Dokumen Karyawan");
    expect(details.querySelector(".grid.gap-3")).toHaveAttribute(
      "class",
      "grid gap-3",
    );
    expect(details.querySelector("section")).not.toHaveAttribute("class");
    fireEvent.click(
      within(details).getByRole("button", { name: "Tampilkan QR Presensi" }),
    );
    const attendanceQrModal = await screen.findByTestId(
      "input-karyawan-presence-qr-modal",
    );
    expect(attendanceQrModal).not.toHaveTextContent("NADIA-501");
    expect(
      within(attendanceQrModal).getByTestId("input-karyawan-presence-qr-code"),
    ).toBeInTheDocument();
    fireEvent.click(
      within(attendanceQrModal).getByRole("button", { name: "Tutup Modal" }),
    );
    expect(
      screen.queryByTestId("input-karyawan-presence-qr-modal"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByTestId("input-karyawan-detail-modal"),
    ).toBeInTheDocument();
    const fileLinks = await screen.findAllByRole("link", {
      name: "Lihat Berkas",
    });
    expect(fileLinks.map((link) => link.getAttribute("href"))).toEqual(
      expect.arrayContaining([
        expect.stringContaining("nadia-ktp.pdf"),
        "/storage/nadia-cv.docx",
      ]),
    );

    fireEvent.click(screen.getByRole("button", { name: "Lihat Berkas" }));
    const imagePreview = await screen.findByTestId(
      "input-karyawan-image-preview-modal",
    );
    expect(
      within(imagePreview).getByRole("img", {
        name: "KTP - Nadia Analis",
      }),
    ).toHaveAttribute("src", "/documents/nadia-ktp.jpg");

    fireEvent.click(
      within(imagePreview).getByRole("button", { name: "Perbesar gambar" }),
    );
    fireEvent.click(
      within(imagePreview).getByRole("button", { name: "Perbesar gambar" }),
    );
    expect(imagePreview).toHaveTextContent("150%");
    fireEvent.click(
      within(imagePreview).getByRole("button", { name: "Skala pas" }),
    );
    expect(imagePreview).toHaveTextContent("100%");
    fireEvent.click(
      within(imagePreview).getByRole("button", { name: "Perkecil gambar" }),
    );
    expect(imagePreview).toHaveTextContent("75%");
    fireEvent.click(
      within(imagePreview).getByRole("button", { name: "Skala pas" }),
    );

    fireEvent.click(
      within(imagePreview).getByRole("button", { name: "Tutup Modal" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Pratinjau foto Nadia Analis" }),
    );
    const photoPreview = await screen.findByTestId(
      "input-karyawan-image-preview-modal",
    );
    expect(
      within(photoPreview).getByRole("img", { name: "Foto Nadia Analis" }),
    ).toHaveAttribute("src", "/documents/nadia.jpg");
    fireEvent.error(
      within(photoPreview).getByRole("img", { name: "Foto Nadia Analis" }),
    );
    expect(within(photoPreview).getByRole("alert")).toHaveTextContent(
      "Gambar tidak dapat dimuat.",
    );
    expect(
      within(photoPreview).getByRole("link", { name: "Buka berkas" }),
    ).toHaveAttribute("href", "/documents/nadia.jpg");
  });

  it("normalizes production and relative storage URLs while preserving external CDN URLs", () => {
    expect(
      resolveDocumentUrl(
        "http://tflxiwdktjfh2w8hpprhs2vr.148.230.99.136.sslip.io/storage/employees/documents/pas_foto/foto.jpg",
      ),
    ).toBe("/storage/employees/documents/pas_foto/foto.jpg");
    expect(
      resolveDocumentUrl(
        "https://erp.slarasnusafoodlab.tech/storage/employees/documents/pas_foto/foto.jpg",
      ),
    ).toBe("/storage/employees/documents/pas_foto/foto.jpg");
    expect(
      resolveDocumentUrl("storage/employees/documents/pas_foto/foto.jpg"),
    ).toBe("/storage/employees/documents/pas_foto/foto.jpg");
    expect(resolveDocumentUrl("https://cdn.foodlab.test/photos/budi.jpg")).toBe(
      "https://cdn.foodlab.test/photos/budi.jpg",
    );
    expect(
      resolveDocumentUrl("https://cdn.foodlab.test/storage/custom.jpg"),
    ).toBe("https://cdn.foodlab.test/storage/custom.jpg");
  });

  it("supports switching between office and outlet tabs with outlet defaults and daily payroll field", async () => {
    vi.mocked(apiClient.fetchEmployeePositions).mockResolvedValue({
      data: [
        { id: 1, code: "STF-A", name: "Analis" },
        { id: 2, code: "CRW-OTL", name: "Crew Outlet" },
      ],
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchEmploymentStatuses).mockResolvedValue({
      data: [
        { id: 1, code: "PKWTT", name: "Karyawan Tetap" },
        { id: 2, code: "PH", name: "Pegawai Harian" },
      ],
      meta: { count: 2 },
    });
    vi.mocked(apiClient.fetchPayrollGrades).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });
    vi.mocked(apiClient.fetchTaxStatuses).mockResolvedValue({
      data: [],
      meta: { count: 0 },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/cho/21/input_karyawan"]}>
          <Routes>
            <Route
              path="/cho/:companyId/input_karyawan"
              element={<ChoInputKaryawanPage />}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByTestId("input-karyawan-tab-office")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByLabelText("Status Pajak")).toBeInTheDocument();
    expect(screen.getByTestId("employee-full-attendance-checkbox")).toBeInTheDocument();
    expect(screen.queryByLabelText("Nominal Payroll Harian")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("input-karyawan-tab-outlet"));

    expect(screen.getByTestId("input-karyawan-tab-outlet")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.queryByLabelText("Status Pajak")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Payroll Grade")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("employee-full-attendance-checkbox"),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nominal Payroll Harian")).toBeInTheDocument();

    expect(
      (screen.getByLabelText("Jabatan") as HTMLSelectElement).value,
    ).toBe("2");
    expect(
      (screen.getByLabelText("Status Karyawan") as HTMLSelectElement).value,
    ).toBe("2");
  });
});
