const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER, 
    pass: process.env.EMAIL_PASS,
  },
});

exports.sendEmail = async (to, subject, html) => {
  return transporter.sendMail({
    from: `"Company Management" <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html,
  });
};
