import { z } from 'zod';
import { demoScenarios, planScenario, planRecovery } from '../domain/simulationRules.js';
import { HttpError } from '../middleware/errorHandling.js';
import { PreparationService } from './PreparationService.js';

export const scenarioSchema = z.object({
  scenario: z.enum(demoScenarios),
  sku: z.string().trim().min(1).max(80).optional(),
  affectedQuantity: z.number().int().positive().max(1000000).optional(),
}).strict();
export const recoverySchema = z.object({
  exceptionId: z.number().int().positive(),
  replacementQuantity: z.number().int().min(0).max(1000000).optional(),
}).strict();

export class SimulationService {
  private readonly preparation = new PreparationService();
  private requireEnabled() {
    if (process.env.SIMULATION_MODE !== 'true') {
      throw new HttpError(403, 'SIMULATION_DISABLED', 'Integrated simulation is disabled.');
    }
  }
  async prepare(id: string, input: z.infer<typeof scenarioSchema>) {
    this.requireEnabled();
    return this.preparation.updateFromCurrent(id, (order) =>
      planScenario(order, input.scenario, input.sku, input.affectedQuantity),
    );
  }
  async resolve(id: string, input: z.infer<typeof recoverySchema>) {
    this.requireEnabled();
    return this.preparation.updateFromCurrent(id, (order) =>
      planRecovery(order, input.exceptionId, input.replacementQuantity),
    );
  }
}
