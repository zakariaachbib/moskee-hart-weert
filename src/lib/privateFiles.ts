// A link to a private file keeps working until it expires, even after someone's access is
// removed, so keep that window short. Access is checked again every time a new link is made.
export const PRIVATE_LINK_SECONDS = 60;
