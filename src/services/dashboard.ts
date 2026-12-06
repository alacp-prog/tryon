import { parseDashboardStats, type DashboardStats } from '@/features/admin/dashboard';
import { getSupabase } from '@/lib/supabase';

/** US17 : chiffres du tableau de bord (fonction SQL réservée au responsable). */
export async function fetchDashboardStats(): Promise<DashboardStats> {
  const { data, error } = await getSupabase().rpc('admin_dashboard_stats');
  if (error) {
    // PGRST202: the function doesn't exist yet (migration 0005 not run).
    if (error.code === 'PGRST202') {
      throw new Error('Tableau de bord indisponible : exécutez la migration 0005 dans Supabase.');
    }
    throw new Error('Impossible de charger le tableau de bord.');
  }
  return parseDashboardStats(data);
}
