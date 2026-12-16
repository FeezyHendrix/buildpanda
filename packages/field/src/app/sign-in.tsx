import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { type TextInput } from "@/platform/browser";
import { Image } from "@/components/atoms/image";
import { Page } from "@/components/molecules/page";
import { Button, Field, Text } from "@/components/atoms";
import { PasswordField } from "@/components/atoms/password-field";
import { signInToField } from "@/api/session";
import logo from "@/assets/images/buildpanda-logo.png";
export default function SignIn() {
    const navigate = useNavigate();
    const passwordInput = useRef<TextInput>(null);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const submitting = useRef(false);
    const canSubmit = email.trim().length > 0 && password.length > 0 && !loading;
    async function handleSubmit() {
        if (!canSubmit || submitting.current)
            return;
        submitting.current = true;
        setError(null);
        setLoading(true);
        try {
            const message = await signInToField(email.trim(), password);
            if (message) {
                setError(message);
                return;
            }
            navigate("/", { replace: true });
        }
        catch {
            setError("Could not connect. Check your connection and try again.");
        }
        finally {
            submitting.current = false;
            setLoading(false);
        }
    }
    return (<Page showSync={false} showAccount={false} className="px-6">
        <div className="field-stack w-full max-w-lg flex-1 justify-center self-center py-8">
          <Image source={logo} aria-label="BuildPanda" contentFit="contain" style={{ height: 40, width: 118 }}/>

          <div className="field-stack pt-8">
            <Text variant="heading" weight="bold" className="text-3xl text-black-500">
              Welcome back
            </Text>
            <Text tone="secondary" className="pt-1 text-sm">
              Your project, from plans to progress.
            </Text>
          </div>

          {error ? (<div className="field-stack mt-6 border border-error-100 bg-error-50 px-4 py-3" aria-live="polite">
              <Text tone="danger" className="text-sm">
                {error}
              </Text>
            </div>) : null}

          <div className="field-stack gap-5 pt-8">
            <Field label="Email address" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" autoCorrect={false} autoComplete="email" keyboardType="email-address" inputMode="email" returnKeyType="next" onSubmitEditing={() => passwordInput.current?.focus()}/>

            <PasswordField ref={passwordInput} label="Password" value={password} onChangeText={setPassword} placeholder="Enter your password" autoCapitalize="none" autoComplete="current-password" returnKeyType="go" onSubmitEditing={handleSubmit}/>

            <Button onPress={handleSubmit} disabled={!canSubmit} loading={loading}>
              Sign in
            </Button>
          </div>

          <Text tone="muted" className="pt-8 text-center text-xs leading-5">
            Field Tools accounts are created by your project manager. Ask them for an invite if you
            can&apos;t sign in.
          </Text>
        </div>
    </Page>);
}
