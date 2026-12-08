import { useWilayahBoundaryQuery } from '@/lib/cmoResources'
import { WilayahBoundaryMap } from '@/modules/CMO/WilayahBoundaryMap'
import type { WilayahLevel } from '@/api/client'

export interface MarketPotentialMapOutlet {
  id: number
  name: string
  address?: string
  latitude_longitude?: string | null
  rating?: number | null
}

interface MarketPotentialMapProps {
  regionAddress: string
  boundaryLevel: WilayahLevel
  boundaryCode: string | null
  outlets: MarketPotentialMapOutlet[]
  onSelectOutlet?: (outletId: number) => void
}

export function MarketPotentialMap({
  regionAddress,
  boundaryLevel,
  boundaryCode,
  outlets,
  onSelectOutlet,
}: MarketPotentialMapProps) {
  const boundaryQuery = useWilayahBoundaryQuery(boundaryLevel, boundaryCode)
  const boundaryError =
    boundaryQuery.error instanceof Error
      ? boundaryQuery.error.message
      : 'Batas wilayah gagal dimuat.'

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {boundaryQuery.isLoading && (
        <p className="text-sm text-muted-foreground" role="status">
          Memuat batas wilayah...
        </p>
      )}
      {boundaryQuery.isError && (
        <p className="text-sm text-destructive" role="alert">
          {boundaryError}
        </p>
      )}
      {!boundaryQuery.isLoading &&
        !boundaryQuery.isError &&
        !boundaryQuery.data && (
          <p className="text-sm text-muted-foreground" role="status">
            Batas wilayah belum tersedia untuk kode wilayah ini.
          </p>
        )}
      <WilayahBoundaryMap
        activeBoundary={boundaryQuery.data ?? null}
        childCollection={null}
        outlets={outlets}
        onSelectOutlet={onSelectOutlet}
        ariaLabel={`Peta wilayah ${regionAddress}`}
        mapHeightClassName="h-full min-h-0 flex-1"
      />
      {boundaryQuery.data && (
        <p className="text-xs text-muted-foreground">
          Menampilkan poligon batas administrasi {regionAddress}.
        </p>
      )}
    </div>
  )
}
