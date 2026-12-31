import { commands, type Permission } from "../../app/contract.gen";
import { SolidButton } from "../../ui/buttons";
import { CheckIcon } from "../../ui/icons";

const PERMISSIONS: { id: Permission; name: string; use: string }[] = [
  {
    id: "accessibility",
    name: "Accessibility",
    use: "Names the element under the pointer",
  },
  {
    id: "screen",
    name: "Screen Recording",
    use: "Takes a picture of what you talk about",
  },
  {
    id: "microphone",
    name: "Microphone",
    use: "Times your words. The audio is never saved",
  },
];

/** All three stay, so that the person sees how far they are. */
export function PermissionsCard({ missing }: { missing: Permission[] }) {
  return (
    <>
      <h2 className="font-semibold">Allow Retouche to see and hear</h2>
      <ul className="mt-2.5 flex flex-col gap-2.5">
        {PERMISSIONS.map(({ id, name, use }) => (
          <li className="flex min-h-8 items-center gap-3" key={id}>
            <div className="grow">
              <p>{name}</p>
              <p className="text-small text-soft">{use}</p>
            </div>
            {missing.includes(id) ? (
              <SolidButton
                aria-label={`Allow ${name}`}
                onClick={() => {
                  void commands.askPermission(id);
                }}
              >
                Allow…
              </SolidButton>
            ) : (
              <span className="text-granted flex items-center gap-1">
                <CheckIcon />
                Allowed
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
