import type { SupabaseClient } from '@supabase/supabase-js';

export class Cleanup {
  private readonly orderIds = new Set<string>();

  constructor(private readonly db: SupabaseClient) {}

  order(id: string) {
    this.orderIds.add(id);
  }

  async run() {
    if (this.orderIds.size === 0) return;
    const ids = [...this.orderIds];

    const { data: orders, error: readError } = await this.db.from('orders').select('client_id').in('id', ids);
    if (readError) throw readError;
    const clientIds = [...new Set((orders ?? []).map((o) => o.client_id).filter((id): id is string => !!id))];

    await this.delete('nakladni', 'order_id', ids);
    await this.delete('bot_address_state', 'order_id', ids);
    await this.delete('orders', 'id', ids);

    for (const clientId of clientIds) {
      const { count, error } = await this.db
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('client_id', clientId);
      if (error) throw error;
      if (count === 0) await this.delete('clients', 'id', [clientId]);
    }
  }

  private async delete(table: string, column: string, values: string[]) {
    const { error } = await this.db.from(table).delete().in(column, values);
    if (error) throw new Error(`Cleanup of ${table} failed: ${error.message}`);
  }
}
