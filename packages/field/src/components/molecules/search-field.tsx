import Ionicons from "@/components/atoms/icon";
import { TextInput } from "@/platform/browser";
import { ICON_MUTED, ICON_SUBTLE } from "@/constants/colors";
export function SearchField({ value, onChange, placeholder, }: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
}) {
    return (<div className="field-stack min-h-11 flex-row items-center gap-2 border border-transparent bg-surface-alt pl-3 pr-0.5 focus-within:border-black-500 focus-within:bg-surface">
      <Ionicons name="search" size={18} color={ICON_MUTED}/>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} aria-label={placeholder} placeholderTextColor={ICON_SUBTLE} autoCapitalize="none" autoCorrect={false} returnKeyType="search" className="min-h-11 min-w-0 flex-1 font-inter text-base text-black-500 outline-none placeholder:text-grey-450"/>
      {value.length > 0 ? (<button onClick={() => onChange("")} role="button" aria-label="Clear search" className="h-11 w-11 items-center justify-center active:bg-hairline" type="button">
          <Ionicons name="close-circle" size={18} color={ICON_SUBTLE}/>
        </button>) : null}
    </div>);
}
