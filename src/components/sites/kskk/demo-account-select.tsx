import { useStore } from "./store";

export function DemoAccountSelect({
  label,
  placeholder,
  value,
  disabled,
  onSelect,
}: {
  label: string;
  placeholder: string;
  value?: string;
  disabled: boolean;
  onSelect: (email: string, password: string) => void;
}) {
  const { demoLogin, sessionEmail } = useStore();
  if (!demoLogin) return null;
  const switching = value === undefined;
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      disabled={disabled}
      onChange={(event) => {
        const username = event.target.value;
        const account = demoLogin.groups.flatMap((group) => group.accounts).find((a) => a.username === username);
        if (!account) return onSelect("", "");
        const suffix = account.domain ? demoLogin.sotkSuffix : demoLogin.suffix;
        onSelect(`${username}@${account.domain ?? "gmail.com"}`, suffix ? username + suffix : "");
      }}
    >
      <option value="" disabled={switching}>{placeholder}</option>
      {demoLogin.groups.map(({ label, accounts }) => (
        <optgroup key={label} label={label}>
          {accounts.map((account) => {
            const current = switching && sessionEmail === `${account.username}@${account.domain ?? "gmail.com"}`;
            return (
              <option key={account.username} value={account.username} disabled={current}>
                {account.label}{current ? " (akun aktif)" : ""}
              </option>
            );
          })}
        </optgroup>
      ))}
    </select>
  );
}
