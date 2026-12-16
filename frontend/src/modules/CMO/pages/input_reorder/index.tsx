import { Navigate, useParams } from 'react-router-dom';

export default function CmoInputReorderPage() {
  const { companyId } = useParams<{ companyId: string }>();

  return (
    <Navigate
      to={
        companyId
          ? `/cmo/${companyId}/paket_usaha?workspace=reorder`
          : '/dashboard'
      }
      replace
    />
  );
}
