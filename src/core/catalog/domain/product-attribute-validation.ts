import { BadRequestException } from '@nestjs/common';
import { ProductAttributeType } from './catalog.enums';

export type ProductAttributeInput = { key: string; label: string; value: string; valueType?: ProductAttributeType; unitCode?: string };
type AttributeDefinition = { key: string; label: string; type: string; options: string[]; unitCode?: string; validation?: unknown; required: boolean; isVariantAxis: boolean };

export function validateCatalogProductAttributes(definitions: AttributeDefinition[], attributes: ProductAttributeInput[], enforceRequired = true, variantOnly = false, masterOnly = false): ProductAttributeInput[] {
    const byKey = new Map(definitions.map((definition) => [definition.key, definition]));
    const seen = new Set<string>();
    const normalized: ProductAttributeInput[] = [];
    for (const attribute of attributes) {
      const definition = byKey.get(attribute.key);
      if (!definition || seen.has(attribute.key)) throw new BadRequestException('Unknown or duplicate category attribute: ' + attribute.key);
      if (variantOnly && !definition.isVariantAxis) throw new BadRequestException('Attribute is not configured as a product variant axis: ' + attribute.key);
      if (masterOnly && definition.isVariantAxis) throw new BadRequestException('Variant-axis attributes must be assigned to a product variant: ' + attribute.key);
      seen.add(attribute.key);
      const value = String(attribute.value);
      if (!value.trim()) throw new BadRequestException('Empty product attribute value: ' + attribute.key);
      if (definition.type === 'select' && !definition.options.includes(value)) throw new BadRequestException('Invalid option for ' + attribute.key);
      if (definition.type === 'multiselect') {
        let values: unknown;
        try { values = JSON.parse(value); } catch { throw new BadRequestException('Multiselect value must be a JSON string array.'); }
        if (!Array.isArray(values) || values.length === 0 || values.some((item) => typeof item !== 'string' || (definition.options.length && !definition.options.includes(item)))) {
          throw new BadRequestException('Invalid multiselect values for ' + attribute.key);
        }
      }
      if (definition.type === 'number' || definition.type === 'range') {
        const number = Number(value);
        if (!Number.isFinite(number)) throw new BadRequestException('Numeric value required for ' + attribute.key);
        const validation = definition.validation as { min?: number; max?: number } | undefined;
        if (validation?.min !== undefined && number < validation.min) throw new BadRequestException('Value is below minimum for ' + attribute.key);
        if (validation?.max !== undefined && number > validation.max) throw new BadRequestException('Value exceeds maximum for ' + attribute.key);
      }
      if (definition.type === 'boolean' && !['true', 'false'].includes(value)) throw new BadRequestException('Boolean value required for ' + attribute.key);
      if (definition.unitCode && attribute.unitCode && definition.unitCode !== attribute.unitCode) throw new BadRequestException('Invalid unit for ' + attribute.key);
      normalized.push({
        key: definition.key,
        label: definition.label,
        value,
        valueType: definition.type as ProductAttributeType,
        ...(definition.unitCode ? { unitCode: definition.unitCode } : {}),
      });
    }
    if (enforceRequired) {
      for (const definition of definitions) {
        if (definition.required && (!variantOnly || definition.isVariantAxis) && (!masterOnly || !definition.isVariantAxis) && !seen.has(definition.key)) throw new BadRequestException('Required product attribute missing: ' + definition.key);
      }
    }
    return normalized;
}
