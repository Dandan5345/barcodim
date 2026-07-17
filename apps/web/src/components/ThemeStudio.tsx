import { Check, Palette, RotateCcw, Sliders } from "lucide-react";
import { useState, type CSSProperties } from "react";
import {
  LAYOUTS,
  PALETTES,
  paletteDef,
  resolveTheme,
  themeClassName,
  themeVars,
} from "../theme/themes";

export interface ThemeStudioValue {
  layout: string;
  palette: string;
  primaryColor?: string | undefined;
  accentColor?: string | undefined;
  textColor?: string | undefined;
  surfaceColor?: string | undefined;
}

interface ThemeStudioProps {
  value: ThemeStudioValue;
  onChange: (patch: Partial<ThemeStudioValue>) => void;
}

const COLOR_FIELDS = [
  { key: "primaryColor", label: "צבע ראשי", from: "primary" },
  { key: "accentColor", label: "צבע משני", from: "accent" },
  { key: "textColor", label: "צבע טקסט", from: "text" },
  { key: "surfaceColor", label: "צבע משטח", from: "surface" },
] as const;

export function ThemeStudio({ value, onChange }: ThemeStudioProps) {
  const [advanced, setAdvanced] = useState(false);
  const palette = paletteDef(value.palette);
  const resolved = resolveTheme(value);

  const effective = (field: (typeof COLOR_FIELDS)[number]) => {
    const override = value[field.key];
    if (override) return override;
    const base = palette[field.from];
    // color inputs need a hex; fall back to primary for translucent surfaces
    return base.startsWith("#") ? base : palette.primary;
  };

  return (
    <div
      className="theme-studio"
      style={
        {
          "--event-color": resolved.primary,
          "--ts-accent": resolved.primary,
        } as CSSProperties
      }
    >
      <div className="ts-block">
        <div className="ts-block-title">
          <Palette />
          <div>
            <h3>עיצוב האירוע</h3>
            <p>בחרו מבנה עמוד — גדלים, מיקום כפתורים וסגנון גלריה</p>
          </div>
        </div>
        <div className="ts-layout-grid">
          {LAYOUTS.map((layout) => {
            const resolved = resolveTheme({
              layout: layout.id,
              palette: value.palette,
              primaryColor: value.primaryColor,
              accentColor: value.accentColor,
            });
            return (
              <button
                type="button"
                key={layout.id}
                className={`ts-layout ${value.layout === layout.id ? "active" : ""}`}
                onClick={() => onChange({ layout: layout.id })}
                aria-pressed={value.layout === layout.id}
              >
                <span
                  className={themeClassName(resolved, "ts-layout-mini")}
                  data-layout={layout.id}
                  style={themeVars(resolved)}
                >
                  <i className="ts-mini-bar" />
                  <i className="ts-mini-btn" />
                  <i className="ts-mini-btn" />
                  <i className="ts-mini-grid" />
                </span>
                <strong>{layout.name}</strong>
                <small>{layout.tagline}</small>
                {value.layout === layout.id && (
                  <span className="ts-check">
                    <Check />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="ts-block">
        <div className="ts-block-title">
          <Palette />
          <div>
            <h3>ערכת צבעים</h3>
            <p>20 ערכות מוכנות, כולל זכוכית שקופה בסגנון iOS</p>
          </div>
        </div>
        <div className="ts-palette-grid">
          {PALETTES.map((option) => (
            <button
              type="button"
              key={option.id}
              className={`ts-swatch ${value.palette === option.id ? "active" : ""} ${
                option.glass ? "glass" : ""
              }`}
              onClick={() =>
                onChange({
                  palette: option.id,
                  primaryColor: undefined,
                  accentColor: undefined,
                  textColor: undefined,
                  surfaceColor: undefined,
                })
              }
              aria-pressed={value.palette === option.id}
              title={option.name}
            >
              <span
                className="ts-swatch-dot"
                style={{
                  background: `linear-gradient(135deg, ${option.primary}, ${option.accent})`,
                }}
              >
                {value.palette === option.id && <Check />}
              </span>
              <small>{option.name}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="ts-block">
        <button
          type="button"
          className="ts-advanced-toggle"
          onClick={() => setAdvanced((current) => !current)}
          aria-expanded={advanced}
        >
          <Sliders /> הגדרות מתקדמות — בחירת צבעים ידנית
        </button>
        {advanced && (
          <div className="ts-advanced">
            <p>אחרי שבחרתם ערכה, אפשר לכוונן כל צבע בנפרד.</p>
            <div className="ts-color-fields">
              {COLOR_FIELDS.map((field) => (
                <label key={field.key} className="ts-color-field">
                  <span>{field.label}</span>
                  <span className="ts-color-input">
                    <input
                      type="color"
                      value={effective(field)}
                      onChange={(event) =>
                        onChange({ [field.key]: event.target.value })
                      }
                    />
                    <em>{value[field.key] ? "מותאם אישית" : "לפי הערכה"}</em>
                  </span>
                </label>
              ))}
            </div>
            <button
              type="button"
              className="ts-reset"
              onClick={() =>
                onChange({
                  primaryColor: undefined,
                  accentColor: undefined,
                  textColor: undefined,
                  surfaceColor: undefined,
                })
              }
            >
              <RotateCcw /> איפוס לצבעי הערכה
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
