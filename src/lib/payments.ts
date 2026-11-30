/**
 * Apakah seorang murid sudah mulai les pada bulan yang berakhir di `monthEnd`.
 *
 * Murid yang baru disetujui pendaftarannya biasanya mulai awal bulan depan,
 * jadi untuk bulan ini ia belum perlu ditagih. Murid tanpa slot tetap dianggap
 * sudah mulai, karena jadwalnya diatur di luar slot (misalnya paket privat).
 */
export function hasStartedBy(
  enrollments: ReadonlyArray<{ start_date: string }>,
  monthEnd: string,
): boolean {
  return (
    enrollments.length === 0 ||
    enrollments.some((enrollment) => enrollment.start_date <= monthEnd)
  );
}
