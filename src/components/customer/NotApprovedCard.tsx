export default function NotApprovedCard() {
  return (
    <div className="mx-auto mt-10 max-w-xl rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-amber-900">
        Account not approved
      </h2>
      <p className="mt-2 text-sm text-amber-800">
        Your account is not yet linked to a customer profile by the admin.
        Please contact admin to activate customer ordering access.
      </p>
    </div>
  );
}